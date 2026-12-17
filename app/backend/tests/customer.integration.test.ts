import { randomInt, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnvironment } from '../src/config/environment.ts';
import { createDatabasePool } from '../src/shared/database/database.ts';
import { runMigrations } from '../src/shared/database/migrate.ts';
import { createLogger } from '../src/shared/logging/logger.ts';
import { resolveSecret } from '../src/shared/security/secrets.ts';
import { createTokenService } from '../src/shared/security/tokens.ts';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (
  databaseUrl &&
  !decodeURIComponent(new URL(databaseUrl).pathname).endsWith('_test')
) {
  throw new Error('TEST_DATABASE_URL must target a database ending in _test.');
}

const origin = 'http://localhost:3000';
const accountRoute = '/api/v1/users/me';
const addresses = accountRoute + '/addresses';
const favorites = accountRoute + '/favorites';
const addressInput = {
  recipientName: 'Fixture Recipient',
  mobile: '+98 (912) 000-0200',
  province: 'Tehran',
  city: 'Tehran',
  postalAddress: 'Test Street 1',
  postalCode: '0000000000',
  label: 'Home',
};

function newIdentity(role: 'customer' | 'admin' = 'customer') {
  const id = randomUUID();
  return {
    id,
    role,
    username: 'customer-' + id,
    mobile: '0986' + String(randomInt(10_000_000)).padStart(7, '0'),
    token: '',
  };
}

describe.skipIf(!databaseUrl)('current customer API', () => {
  const logger = createLogger('silent');
  const customer = newIdentity();
  const other = newIdentity();
  const admin = newIdentity('admin');
  const publicCategory = randomUUID();
  const hiddenCategory = randomUUID();
  const publicProduct = randomUUID();
  const hiddenProduct = randomUUID();
  let pool: Pool;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    const config = parseEnvironment({
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl,
      WEB_ORIGIN: origin,
      COOKIE_SECRET: 'customer-test-cookie-secret-at-least-32-characters',
      SMS_PROVIDER: 'fake',
    });
    pool = createDatabasePool(config, logger);
    await runMigrations(
      pool,
      fileURLToPath(new URL('../migrations/', import.meta.url)),
    );
    const tokens = createTokenService({
      accessSecret: resolveSecret(config, 'ACCESS_TOKEN_SECRET'),
      refreshSecret: resolveSecret(config, 'REFRESH_TOKEN_SECRET'),
      accessTtlSeconds: config.ACCESS_TOKEN_TTL,
    });
    for (const user of [customer, other, admin]) {
      await pool.query(
        `INSERT INTO users (id, mobile, username, password_hash, role, mobile_verified_at)
         VALUES ($1, $2, $3, 'non-login-integration-fixture', $4, now())`,
        [user.id, user.mobile, user.username, user.role],
      );
      user.token = await tokens.createAccessToken({
        userId: user.id,
        role: user.role,
      });
    }
    await pool.query(
      `INSERT INTO categories(id, name, slug, is_active)
       VALUES ($1, 'Public fixture', $3, true), ($2, 'Hidden fixture', $4, false)`,
      [
        publicCategory,
        hiddenCategory,
        'public-' + publicCategory,
        'hidden-' + hiddenCategory,
      ],
    );
    await pool.query(
      `INSERT INTO products(id, category_id, title, slug, price_amount, stock_quantity, is_active)
       VALUES ($1, $2, 'Public product', $3, 120, 4, true),
              ($4, $5, 'Hidden product', $6, 250, 1, true)`,
      [
        publicProduct,
        publicCategory,
        'fixture-' + publicProduct,
        hiddenProduct,
        hiddenCategory,
        'fixture-' + hiddenProduct,
      ],
    );
    app = createApp(config, logger, { pool });
  });

  afterAll(async () => {
    if (!pool) return;
    try {
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
        [customer.id, other.id, admin.id],
      ]);
      await pool.query('DELETE FROM products WHERE id = ANY($1::uuid[])', [
        [publicProduct, hiddenProduct],
      ]);
      await pool.query('DELETE FROM categories WHERE id = ANY($1::uuid[])', [
        [publicCategory, hiddenCategory],
      ]);
    } finally {
      await pool.end();
    }
  });

  function as(user: typeof customer) {
    return request
      .agent(app)
      .set('Authorization', 'Bearer ' + user.token)
      .set('Origin', origin);
  }

  it('only exposes the verified customer profile and rejects changes to protected fields', async () => {
    await request(app).get(accountRoute).expect(401);
    await as(admin).get(accountRoute).expect(403);
    await as(admin).post(addresses).send(addressInput).expect(403);
    await as(admin)
      .put(favorites + '/' + publicProduct)
      .expect(403);
    const profile = await as(customer).get(accountRoute).expect(200);
    expect(profile.headers['cache-control']).toBe('no-store');
    expect(profile.body.data).toEqual({
      id: customer.id,
      mobile: customer.mobile,
      username: customer.username,
      email: null,
      role: 'customer',
      isMobileVerified: true,
    });
    const forbiddenUpdate = await as(customer)
      .patch(accountRoute)
      .send({
        username: 'allowed-name',
        role: 'admin',
        isMobileVerified: false,
        mobile: other.mobile,
      })
      .expect(400);
    expect(forbiddenUpdate.body.error.code).toBe('VALIDATION_ERROR');
    await as(customer)
      .patch(accountRoute)
      .send({ username: other.username.toUpperCase() })
      .expect(409);
    const updated = await as(customer)
      .patch(accountRoute)
      .send({ email: 'NORMALIZED@example.test' })
      .expect(200);
    expect(updated.body.data.email).toBe('normalized@example.test');
    expect(updated.body.data.username).toBe(customer.username);
    const cleared = await as(customer)
      .patch(accountRoute)
      .send({ email: null })
      .expect(200);
    expect(cleared.body.data.email).toBeNull();
  });

  it('scopes addresses by owner and serializes default changes, including deletion', async () => {
    const mine = as(customer);
    const outside = as(other);
    await mine
      .post(addresses)
      .send({ ...addressInput, postalCode: '123' })
      .expect(400);
    const [first, second] = await Promise.all([
      mine.post(addresses).send(addressInput).expect(201),
      mine
        .post(addresses)
        .send({ ...addressInput, label: 'Work' })
        .expect(201),
    ]);
    const firstId = first.body.data.id as string;
    const secondId = second.body.data.id as string;
    expect(first.body.data.mobile).toBe('09120000200');
    expect(
      [first.body.data.isDefault, second.body.data.isDefault].filter(Boolean),
    ).toHaveLength(1);
    const firstPage = await mine
      .get(addresses)
      .query({ page: 1, pageSize: 1 })
      .expect(200);
    expect(firstPage.body.meta).toMatchObject({ totalItems: 2, totalPages: 2 });
    expect(firstPage.body.data[0].isDefault).toBe(true);
    await outside.get(addresses + '/' + firstId).expect(404);
    await outside
      .put(addresses + '/' + firstId)
      .send(addressInput)
      .expect(404);
    await outside.put(addresses + '/' + firstId + '/default').expect(404);
    await outside.delete(addresses + '/' + firstId).expect(404);
    const outsideList = await outside.get(addresses).expect(200);
    expect(outsideList.body.data).toEqual([]);

    await Promise.all([
      mine.put(addresses + '/' + firstId + '/default').expect(200),
      mine.put(addresses + '/' + secondId + '/default').expect(200),
    ]);
    const list = await mine.get(addresses).expect(200);
    expect(
      list.body.data.filter(
        (address: { isDefault: boolean }) => address.isDefault,
      ),
    ).toHaveLength(1);
    const defaultId = list.body.data[0].id as string;
    const survivor = defaultId === firstId ? secondId : firstId;
    const edited = await mine
      .put(addresses + '/' + defaultId)
      .send({
        ...addressInput,
        isDefault: false,
        city: 'Karaj',
      })
      .expect(200);
    expect(edited.body.data).toMatchObject({ isDefault: true, city: 'Karaj' });
    await mine.delete(addresses + '/' + defaultId).expect(200);
    const remaining = await mine.get(addresses).expect(200);
    expect(remaining.body.data).toMatchObject([
      { id: survivor, isDefault: true },
    ]);
    const archived = await pool.query(
      'SELECT deleted_at, is_default FROM addresses WHERE id = $1',
      [defaultId],
    );
    expect(archived.rows[0]).toMatchObject({
      deleted_at: expect.any(Date),
      is_default: false,
    });
    await mine.get(addresses + '/' + defaultId).expect(404);
  });

  it('keeps favorites idempotent and omits the private details of unavailable products', async () => {
    const mine = as(customer);
    const outside = as(other);
    const target = favorites + '/' + publicProduct;
    const initial = await mine.get(target).expect(200);
    expect(initial.body.data.isFavorite).toBe(false);
    await mine.put(favorites + '/' + hiddenProduct).expect(404);
    await Promise.all([
      mine.put(target).expect(200),
      mine.put(target).expect(200),
    ]);
    const list = await mine.get(favorites).expect(200);
    expect(list.body.meta.totalItems).toBe(1);
    expect(list.body.data).toMatchObject([
      {
        productId: publicProduct,
        product: { id: publicProduct, priceToman: '120', isInStock: true },
      },
    ]);
    expect((await outside.get(target).expect(200)).body.data.isFavorite).toBe(
      false,
    );
    await outside.delete(target).expect(200);
    expect((await mine.get(target).expect(200)).body.data.isFavorite).toBe(
      true,
    );
    await pool.query('UPDATE products SET is_active = false WHERE id = $1', [
      publicProduct,
    ]);
    await mine.put(target).expect(404);
    expect((await mine.get(favorites).expect(200)).body.data).toEqual([
      { productId: publicProduct, product: null },
    ]);
    await mine.delete(target).expect(200);
    await mine.delete(target).expect(200);
    expect((await mine.get(favorites).expect(200)).body.data).toEqual([]);
  });
});
