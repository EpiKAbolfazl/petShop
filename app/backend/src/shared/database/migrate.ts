import type { Pool, PoolClient } from 'pg';
import { readOrderedSqlFiles } from './sql-files.ts';

interface AppliedMigrationRow {
  id: string;
  checksum: string;
}

export interface MigrationResult {
  applied: string[];
  existing: string[];
}

async function ensureMigrationTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      checksum char(64) NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

/** Apply immutable SQL files in lexical order while holding a database lock. */
export async function runMigrations(
  pool: Pool,
  directory: string,
): Promise<MigrationResult> {
  const migrations = await readOrderedSqlFiles(directory);
  if (migrations.length === 0) throw new Error('No migration files found.');

  const client = await pool.connect();
  try {
    await client.query(
      "SELECT pg_advisory_lock(hashtext('petshop:migrations'))",
    );
    await ensureMigrationTable(client);
    const appliedResult = await client.query<AppliedMigrationRow>(
      'SELECT id, checksum FROM schema_migrations ORDER BY id',
    );
    const appliedById = new Map(
      appliedResult.rows.map((row) => [row.id, row.checksum]),
    );
    const applied: string[] = [];
    const existing: string[] = [];

    for (const migration of migrations) {
      const priorChecksum = appliedById.get(migration.id);
      if (priorChecksum) {
        if (priorChecksum !== migration.checksum) {
          throw new Error('Applied migration checksum does not match.');
        }
        existing.push(migration.id);
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query(
          'INSERT INTO schema_migrations (id, checksum) VALUES ($1, $2)',
          [migration.id, migration.checksum],
        );
        await client.query('COMMIT');
        applied.push(migration.id);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    return { applied, existing };
  } finally {
    await client
      .query("SELECT pg_advisory_unlock(hashtext('petshop:migrations'))")
      .catch(() => undefined);
    client.release();
  }
}
