import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLogger } from '../src/shared/logging/logger.ts';
import {
  createDatabasePool,
  verifyDatabaseConnection,
  withTransaction,
} from '../src/shared/database/database.ts';
import { runMigrations } from '../src/shared/database/migrate.ts';
import { runSeeds } from '../src/shared/database/seed.ts';
import { provisionSeedAdministrator } from '../src/shared/database/seed-auth.ts';
import { verifyPassword } from '../src/shared/security/password.ts';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const migrationsDirectory = fileURLToPath(
  new URL('../migrations/', import.meta.url),
);
const seedsDirectory = fileURLToPath(new URL('../seeds/', import.meta.url));

function isIsolatedTestDatabase(value: string): boolean {
  try {
    const databaseName = decodeURIComponent(new URL(value).pathname.slice(1));
    return databaseName.endsWith('_test');
  } catch {
    return false;
  }
}

if (testDatabaseUrl && !isIsolatedTestDatabase(testDatabaseUrl)) {
  throw new Error('TEST_DATABASE_URL must target a database ending in _test.');
}

describe.skipIf(!testDatabaseUrl)('PostgreSQL schema', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = createDatabasePool(
      {
        DATABASE_URL: testDatabaseUrl!,
        DATABASE_POOL_MAX: 3,
        DATABASE_IDLE_TIMEOUT_MS: 1000,
        DATABASE_CONNECTION_TIMEOUT_MS: 5000,
      },
      createLogger('silent'),
    );
    await verifyDatabaseConnection(pool);
    await runMigrations(pool, migrationsDirectory);
    await runSeeds(pool, seedsDirectory);
  });

  afterAll(async () => {
    await pool?.end();
  });

  async function inRolledBackTransaction(
    operation: (client: PoolClient) => Promise<void>,
  ): Promise<void> {
    const client = await pool.connect();
    await client.query('BEGIN');
    try {
      await operation(client);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  }

  it('applies migrations once and initializes every Phase 2 table', async () => {
    const secondRun = await runMigrations(pool, migrationsDirectory);
    expect(secondRun.applied).toEqual([]);
    expect(secondRun.existing).toEqual([
      '001_initial_schema.sql',
      '002_authentication_security.sql',
      '003_checkout_cart_version.sql',
    ]);

    const result = await pool.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const tables = result.rows.map((row) => row.table_name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'users',
        'otp_codes',
        'refresh_tokens',
        'audit_logs',
        'categories',
        'products',
        'product_images',
        'addresses',
        'carts',
        'cart_items',
        'orders',
        'order_items',
        'order_status_history',
        'comments',
        'ratings',
        'favorites',
        'auth_rate_limits',
      ]),
    );
  });

  it('enforces one active cart and one default address per customer', async () => {
    await inRolledBackTransaction(async (client) => {
      const userId = 'a0000000-0000-4000-8000-000000000001';
      await client.query(
        `INSERT INTO users (id, mobile, password_hash)
         VALUES ($1, '+989999991001', 'test-hash')`,
        [userId],
      );
      await client.query('INSERT INTO carts (user_id) VALUES ($1)', [userId]);
      await expect(
        client.query('INSERT INTO carts (user_id) VALUES ($1)', [userId]),
      ).rejects.toMatchObject({ code: '23505' });
    });

    await inRolledBackTransaction(async (client) => {
      const userId = 'a0000000-0000-4000-8000-000000000002';
      await client.query(
        `INSERT INTO users (id, mobile, password_hash)
         VALUES ($1, '+989999991002', 'test-hash')`,
        [userId],
      );
      await client.query(
        `INSERT INTO addresses (
           user_id, recipient_name, mobile, province, city,
           postal_address, postal_code, is_default
         ) VALUES ($1, 'Test', '+989999991001', 'Test', 'Test', 'Test', '0', true)`,
        [userId],
      );
      await expect(
        client.query(
          `INSERT INTO addresses (
             user_id, recipient_name, mobile, province, city,
             postal_address, postal_code, is_default
           ) VALUES ($1, 'Test', '+989999991001', 'Test', 'Test', 'Test', '0', true)`,
          [userId],
        ),
      ).rejects.toMatchObject({ code: '23505' });
    });
  });

  it('rejects category cycles and invalid product amounts', async () => {
    await inRolledBackTransaction(async (client) => {
      const parentId = 'b0000000-0000-4000-8000-000000000001';
      const childId = 'b0000000-0000-4000-8000-000000000002';
      await client.query(
        `INSERT INTO categories (id, name, slug)
         VALUES ($1, 'Parent', 'test-parent')`,
        [parentId],
      );
      await client.query(
        `INSERT INTO categories (id, name, slug, parent_id)
         VALUES ($1, 'Child', 'test-child', $2)`,
        [childId, parentId],
      );
      await expect(
        client.query('UPDATE categories SET parent_id = $1 WHERE id = $2', [
          childId,
          parentId,
        ]),
      ).rejects.toMatchObject({ code: '23514' });
    });

    await inRolledBackTransaction(async (client) => {
      const parentId = 'b0000000-0000-4000-8000-000000000003';
      await client.query(
        `INSERT INTO categories (id, name, slug)
         VALUES ($1, 'Products', 'test-products')`,
        [parentId],
      );
      await expect(
        client.query(
          `INSERT INTO products (
             category_id, title, slug, price_amount, stock_quantity
           ) VALUES ($1, 'Invalid', 'invalid-product', -1, 0)`,
          [parentId],
        ),
      ).rejects.toMatchObject({ code: '23514' });
    });
  });

  it('repeats seeds without duplicating or overwriting demo records', async () => {
    const result = await runSeeds(pool, seedsDirectory);
    expect(result.applied).toEqual([]);
    expect(result.existing).toEqual([
      '001_demo_data.sql',
      '002_normalize_seed_identities.sql',
    ]);
    const users = await pool.query<{ role: string; count: string }>(
      `SELECT role, count(*) FROM users
       WHERE username LIKE 'seed_%' GROUP BY role ORDER BY role`,
    );
    expect(users.rows).toEqual(
      expect.arrayContaining([
        { role: 'admin', count: '1' },
        { role: 'customer', count: '3' },
      ]),
    );
  });

  it('provisions an explicitly configured local administrator with Argon2id', async () => {
    await inRolledBackTransaction(async (client) => {
      const password = 'LocalAdminPassword2026!';
      await provisionSeedAdministrator(client, {
        mobile: '09999990001',
        username: 'seed_admin',
        email: 'admin@seed.example.invalid',
        password,
      });
      const result = await client.query<{ password_hash: string }>(
        `SELECT password_hash FROM users
         WHERE id = '00000000-0000-4000-8000-000000000001'`,
      );
      expect(result.rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
      await expect(
        verifyPassword(password, result.rows[0]!.password_hash),
      ).resolves.toBe(true);
    });
  });

  it('preserves historical order snapshots when products and addresses change', async () => {
    await inRolledBackTransaction(async (client) => {
      const orderId = '50000000-0000-4000-8000-000000000001';
      const readSnapshot = () =>
        client.query(
          `SELECT orders.total_amount, orders.delivery_postal_address, orders.source_address_id,
                order_items.product_title, order_items.unit_price_amount
         FROM orders JOIN order_items ON order_items.order_id = orders.id
         WHERE orders.id = $1`,
          [orderId],
        );
      const before = await readSnapshot();
      expect(before.rows).toHaveLength(1);
      await client.query(
        `UPDATE products SET title = 'Changed title', price_amount = 1
         WHERE id = '20000000-0000-4000-8000-000000000001'`,
      );
      await client.query(
        `UPDATE addresses SET postal_address = 'Changed address'
         WHERE id = '40000000-0000-4000-8000-000000000001'`,
      );
      expect((await readSnapshot()).rows).toEqual(before.rows);
      await client.query(
        `UPDATE addresses SET deleted_at = now(), is_default = false
         WHERE id = '40000000-0000-4000-8000-000000000001'`,
      );
      expect((await readSnapshot()).rows).toEqual(before.rows);
    });
  });

  it('rolls back failed multi-write operations and releases the client', async () => {
    const categoryId = 'c0000000-0000-4000-8000-000000000001';
    await expect(
      withTransaction(pool, async (client) => {
        await client.query(
          `INSERT INTO categories (id, name, slug)
         VALUES ($1, 'Rollback', 'test-rollback')`,
          [categoryId],
        );
        await client.query(
          `INSERT INTO products (
           category_id, title, slug, price_amount, stock_quantity
         ) VALUES ($1, 'Invalid stock', 'invalid-stock', 1, -1)`,
          [categoryId],
        );
      }),
    ).rejects.toMatchObject({ kind: 'constraint' });
    const result = await pool.query('SELECT id FROM categories WHERE id = $1', [
      categoryId,
    ]);
    expect(result.rowCount).toBe(0);
    expect(pool.waitingCount).toBe(0);
    expect(pool.idleCount).toBe(pool.totalCount);
  });

  it.each([
    [
      'rating uniqueness',
      `INSERT INTO ratings (user_id, product_id, score)
      VALUES ('00000000-0000-4000-8000-000000000002',
              '20000000-0000-4000-8000-000000000001', 4)`,
      '23505',
    ],
    [
      'rating range',
      `INSERT INTO ratings (user_id, product_id, score)
      VALUES ('00000000-0000-4000-8000-000000000002',
              '20000000-0000-4000-8000-000000000002', 6)`,
      '23514',
    ],
    [
      'favorite uniqueness',
      `INSERT INTO favorites (user_id, product_id)
      VALUES ('00000000-0000-4000-8000-000000000002',
              '20000000-0000-4000-8000-000000000002')`,
      '23505',
    ],
    [
      'foreign-key ownership',
      `INSERT INTO favorites (user_id, product_id)
      VALUES ('ffffffff-ffff-4fff-8fff-ffffffffffff',
              '20000000-0000-4000-8000-000000000001')`,
      '23503',
    ],
    [
      'order-item totals',
      `UPDATE order_items SET line_total_amount = 0
      WHERE id = '60000000-0000-4000-8000-000000000001'`,
      '23514',
    ],
  ])('enforces %s', async (_name, sql, code) => {
    await inRolledBackTransaction(async (client) => {
      await expect(client.query(sql)).rejects.toMatchObject({ code });
    });
  });
});
