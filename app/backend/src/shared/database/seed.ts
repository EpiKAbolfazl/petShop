import type { Pool } from 'pg';
import { readOrderedSqlFiles } from './sql-files.ts';

export interface SeedResult {
  applied: string[];
  existing: string[];
}

/** Apply versioned, deterministic seed files once to a migrated database. */
export async function runSeeds(
  pool: Pool,
  directory: string,
): Promise<SeedResult> {
  const seeds = await readOrderedSqlFiles(directory);
  if (seeds.length === 0) throw new Error('No seed files found.');

  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext('petshop:seeds'))");
    const migrationTable = await client.query<{ exists: boolean }>(
      "SELECT to_regclass('public.schema_migrations') IS NOT NULL AS exists",
    );
    if (!migrationTable.rows[0]?.exists) {
      throw new Error('Run migrations before seeds.');
    }
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_seeds (
        id text PRIMARY KEY,
        checksum char(64) NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const appliedResult = await client.query<{ id: string; checksum: string }>(
      'SELECT id, checksum FROM schema_seeds ORDER BY id',
    );
    const appliedById = new Map(
      appliedResult.rows.map((row) => [row.id, row.checksum]),
    );
    const applied: string[] = [];
    const existing: string[] = [];

    for (const seed of seeds) {
      const priorChecksum = appliedById.get(seed.id);
      if (priorChecksum) {
        if (priorChecksum !== seed.checksum) {
          throw new Error('Applied seed checksum does not match.');
        }
        existing.push(seed.id);
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(seed.sql);
        await client.query(
          'INSERT INTO schema_seeds (id, checksum) VALUES ($1, $2)',
          [seed.id, seed.checksum],
        );
        await client.query('COMMIT');
        applied.push(seed.id);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    return { applied, existing };
  } finally {
    await client
      .query("SELECT pg_advisory_unlock(hashtext('petshop:seeds'))")
      .catch(() => undefined);
    client.release();
  }
}
