import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnvironment } from '../src/config/environment.ts';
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
const cart = '/api/v1/cart';
const orders = '/api/v1/orders';
const addressInput = {
  recipientName: 'Fixture Recipient',
  mobile: '09120000200',
  province: 'Tehran',
  city: 'Tehran',
  postalAddress: 'Test Street 1',
  postalCode: '0000000000',
};

describe.skipIf(!databaseUrl)('cart and checkout API', () => {
  const logger = createLogger('silent');
  const schema = 'commerce_' + randomUUID().replaceAll('-', '');
  let root: Pool;
  let pool: Pool;
  let app: ReturnType<typeof createApp>;
  let tokens: ReturnType<typeof createTokenService>;
  let mobileSequence = 0;
  let hasSchema = false;

  beforeAll(async () => {
    root = new Pool({ connectionString: databaseUrl });
    await root.query(`CREATE SCHEMA "${schema}"`);
    hasSchema = true;
    pool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schema}`,
    });
    const config = parseEnvironment({
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl,
      WEB_ORIGIN: origin,
      COOKIE_SECRET: 'commerce-test-cookie-secret-at-least-32-characters',
      SMS_PROVIDER: 'fake',
    });
    tokens = createTokenService({
      accessSecret: resolveSecret(config, 'ACCESS_TOKEN_SECRET'),
      refreshSecret: resolveSecret(config, 'REFRESH_TOKEN_SECRET'),
      accessTtlSeconds: config.ACCESS_TOKEN_TTL,
    });
    await runMigrations(
      pool,
      fileURLToPath(new URL('../migrations/', import.meta.url)),
    );
    app = createApp(config, logger, { pool });
  });

  afterAll(async () => {
    await pool?.end();
    try {
      if (hasSchema) await root.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await root?.end();
    }
  });

  async function identity(
    role: 'customer' | 'admin' = 'customer',
    isVerified = true,
  ) {
    const id = randomUUID();
    const mobile = '0987' + String(++mobileSequence).padStart(7, '0');
    await pool.query(
      `INSERT INTO users (id, mobile, password_hash, role, mobile_verified_at)
       VALUES ($1, $2, 'non-login-integration-fixture', $3, CASE WHEN $4 THEN now() END)`,
      [id, mobile, role, isVerified],
    );
    const token = await tokens.createAccessToken({ userId: id, role });
    return request
      .agent(app)
      .set('Authorization', 'Bearer ' + token)
      .set('Origin', origin);
  }

  async function product(stock: number, price = 120, isPublic = true) {
    const id = randomUUID();
    const category = randomUUID();
    await pool.query(
      'INSERT INTO categories(id, name, slug, is_active) VALUES ($1, $2, $3, $4)',
      [category, 'Fixture category', category, isPublic],
    );
    await pool.query(
      `INSERT INTO products(id, category_id, title, slug, price_amount, stock_quantity, is_active)
       VALUES ($1::uuid, $2, 'Fixture product', $1::uuid::text, $3, $4, true)`,
      [id, category, price, stock],
    );
    return id;
  }

  async function stock(productId: string) {
    const { rows } = await pool.query<{ quantity: number }>(
      'SELECT stock_quantity AS quantity FROM products WHERE id = $1',
      [productId],
    );
    return rows[0]!.quantity;
  }

  const createAddress = (as: Awaited<ReturnType<typeof identity>>) =>
    as.post('/api/v1/users/me/addresses').send(addressInput).expect(201);

  it('authorizes cart ownership, requires valid quantities and gives stock recovery data', async () => {
    const [buyer, other, admin, unverified, productId, privateProduct] =
      await Promise.all([
        identity(),
        identity(),
        identity('admin'),
        identity('customer', false),
        product(4),
        product(3, 250, false),
      ]);
    await request(app).get(cart).expect(401);
    await unverified.get(cart).expect(401);
    await admin.get(cart).expect(403);
    await admin.get(orders).expect(403);
    for (const quantity of [0, -1, 1.5, 100, '2']) {
      await buyer
        .post(cart + '/items')
        .send({ productId, quantity })
        .expect(400);
    }
    await buyer
      .post(cart + '/items')
      .send({ productId, quantity: 1, priceToman: '1' })
      .expect(400);
    const hidden = await buyer
      .post(cart + '/items')
      .send({ productId: privateProduct, quantity: 1 })
      .expect(409);
    expect(hidden.body.error.code).toBe('PRODUCT_UNAVAILABLE');
    const added = await buyer
      .post(cart + '/items')
      .send({ productId, quantity: 2 })
      .expect(200);
    expect(added.headers['cache-control']).toBe('no-store');
    expect(added.body.data).toMatchObject({
      itemCount: 2,
      subtotalToman: '240',
      deliveryToman: '0',
      totalToman: '240',
      items: [
        { productId, quantity: 2, availableQuantity: 4, lineTotalToman: '240' },
      ],
    });
    expect(await stock(productId)).toBe(4);
    await other
      .put(cart + '/items/' + productId)
      .send({ quantity: 1 })
      .expect(404);
    await other.delete(cart + '/items/' + productId).expect(200);
    await pool.query('UPDATE products SET stock_quantity = 1 WHERE id = $1', [
      productId,
    ]);
    const conflict = await buyer
      .put(cart + '/items/' + productId)
      .send({ quantity: 2 })
      .expect(409);
    expect(conflict.body.error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      fields: { productId: [productId], availableQuantity: ['1'] },
    });
    const updated = await buyer
      .put(cart + '/items/' + productId)
      .send({ quantity: 1 })
      .expect(200);
    expect(updated.body.data.subtotalToman).toBe('120');
    await pool.query('UPDATE products SET is_active = false WHERE id = $1', [
      productId,
    ]);
    const unavailable = await buyer.get(cart).expect(200);
    expect(unavailable.body.data.items[0]).toMatchObject({
      isAvailable: false,
      availableQuantity: 0,
    });
    const empty = await buyer.delete(cart).expect(200);
    expect(empty.body.data).toMatchObject({ items: [], subtotalToman: '0' });
  });

  it('creates one order for concurrent retries and restores stock at most once on cancellation', async () => {
    const [buyer, other, productId] = await Promise.all([
      identity(),
      identity(),
      product(2),
    ]);
    const [address, wrongAddress] = await Promise.all([
      createAddress(buyer),
      createAddress(other),
    ]);
    const added = await buyer
      .post(cart + '/items')
      .send({ productId, quantity: 2 })
      .expect(200);
    const body = {
      addressId: address.body.data.id,
      cartVersion: added.body.data.version,
    };
    const key = randomUUID();

    await buyer.post(orders).send(body).expect(400);
    await buyer
      .post(orders)
      .set('Idempotency-Key', key)
      .send({ ...body, addressId: wrongAddress.body.data.id })
      .expect(404);
    const responses = await Promise.all([
      buyer.post(orders).set('Idempotency-Key', key).send(body),
      buyer.post(orders).set('Idempotency-Key', key).send(body),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
    const [first, second] = responses.map((response) => response.body.data);
    expect(first.id).toBe(second.id);
    expect(first).toMatchObject({
      status: 'pending_confirmation',
      totalToman: '240',
      canCancel: true,
      address: {
        recipientName: addressInput.recipientName,
        postalAddress: addressInput.postalAddress,
      },
      items: [{ title: 'Fixture product', unitPriceToman: '120', quantity: 2 }],
      history: [{ previousStatus: null, status: 'pending_confirmation' }],
    });
    expect(await stock(productId)).toBe(0);
    const newCart = await buyer.get(cart).expect(200);
    expect(newCart.body.data.items).toEqual([]);

    const keyConflict = await buyer
      .post(orders)
      .set('Idempotency-Key', key)
      .send({ ...body, cartVersion: newCart.body.data.version })
      .expect(409);
    expect(keyConflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');

    const path = orders + '/' + first.id;
    await other.get(path).expect(404);
    await other.post(path + '/cancellation').expect(404);
    const list = await buyer.get(orders + '?page=1&pageSize=1').expect(200);
    expect(list.body.meta.totalItems).toBe(1);
    expect(list.body.data[0].id).toBe(first.id);

    await buyer
      .delete('/api/v1/users/me/addresses/' + body.addressId)
      .expect(200);
    await pool.query(
      'UPDATE products SET title = $1, price_amount = 999 WHERE id = $2',
      ['Updated product', productId],
    );
    const details = await buyer.get(path).expect(200);
    expect(details.body.data.address).toEqual(first.address);
    expect(details.body.data.items).toEqual(first.items);

    const cancellations = await Promise.all([
      buyer.post(path + '/cancellation'),
      buyer.post(path + '/cancellation'),
    ]);
    expect(cancellations.map(({ status }) => status).sort()).toEqual([
      200, 409,
    ]);
    const cancelled = cancellations.find(({ status }) => status === 200)!.body
      .data;
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      canCancel: false,
      history: [
        { status: 'pending_confirmation' },
        { status: 'cancelled', previousStatus: 'pending_confirmation' },
      ],
    });
    expect(await stock(productId)).toBe(2);
    const audit = await pool.query(
      'SELECT action FROM audit_logs WHERE resource_id = $1 ORDER BY action',
      [first.id],
    );
    expect(audit.rows.map(({ action }) => action)).toEqual([
      'order.cancelled',
      'order.created',
    ]);
  });

  it('rejects price changes and concurrent stock races without spending stock twice', async () => {
    const [buyer, other, productId] = await Promise.all([
      identity(),
      identity(),
      product(1),
    ]);
    const [buyerAddress, otherAddress] = await Promise.all([
      createAddress(buyer),
      createAddress(other),
    ]);
    const prepare = async (as: typeof buyer, addressId: string) => {
      const current = await as
        .post(cart + '/items')
        .send({ productId, quantity: 1 })
        .expect(200);
      return { addressId, cartVersion: current.body.data.version };
    };
    const stale = await prepare(buyer, buyerAddress.body.data.id);
    await pool.query('UPDATE products SET price_amount = 230 WHERE id = $1', [
      productId,
    ]);
    const repriced = await buyer
      .post(orders)
      .set('Idempotency-Key', randomUUID())
      .send(stale)
      .expect(409);
    expect(repriced.body.error.code).toBe('CART_CHANGED');
    expect(await stock(productId)).toBe(1);
    const current = await buyer.get(cart).expect(200);
    const otherBody = await prepare(other, otherAddress.body.data.id);

    const race = await Promise.all([
      buyer
        .post(orders)
        .set('Idempotency-Key', randomUUID())
        .send({ ...stale, cartVersion: current.body.data.version }),
      other.post(orders).set('Idempotency-Key', randomUUID()).send(otherBody),
    ]);
    expect(race.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(race.find(({ status }) => status === 409)!.body.error.code).toBe(
      'INSUFFICIENT_STOCK',
    );
    expect(await stock(productId)).toBe(0);

    const winner = race[0]!.status === 201 ? buyer : other;
    const shippedId = race.find(({ status }) => status === 201)!.body.data.id;
    await pool.query("UPDATE orders SET status = 'shipped' WHERE id = $1", [
      shippedId,
    ]);
    const conflict = await winner
      .post(`${orders}/${shippedId}/cancellation`)
      .expect(409);
    expect(conflict.body.error.code).toBe('ORDER_CANCELLATION_UNAVAILABLE');
    expect(await stock(productId)).toBe(0);
  });
});
