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

  it('limits concurrent comments and enforces ownership and moderation states', async () => {
    const [buyer, other, admin, unverified, productId, privateProduct] =
      await Promise.all([
        identity(),
        identity(),
        identity('admin'),
        identity('customer', false),
        product(4),
        product(1, 120, false),
      ]);
    const comments = '/api/v1/users/me/comments';
    const state = `/api/v1/users/me/feedback/products/${productId}`;
    const publicComments = `/api/v1/products/${productId}/comments`;
    const input = { productId, content: '  A useful product.  ' };

    await request(app).get(comments).expect(401);
    await admin.post(comments).send(input).expect(403);
    await unverified.post(comments).send(input).expect(401);
    await buyer
      .post(comments)
      .send({ ...input, status: 'approved' })
      .expect(400);
    await buyer
      .post(comments)
      .send({ ...input, isVerifiedPurchase: true })
      .expect(400);
    for (const content of ['   ', 'x'.repeat(2001), 'invalid\0text']) {
      await buyer
        .post(comments)
        .send({ ...input, content })
        .expect(400);
    }
    await buyer
      .post(comments)
      .send({ ...input, productId: privateProduct })
      .expect(404);

    const attempts = await Promise.all([
      buyer.post(comments).send(input),
      buyer.post(comments).send(input),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([201, 409]);
    const created = attempts.find(({ status }) => status === 201)!.body.data;
    expect(created).toMatchObject({
      content: 'A useful product.',
      status: 'pending',
      isVerifiedPurchase: false,
    });
    const path = `${comments}/${created.id}`;
    expect(
      (await request(app).get(publicComments).expect(200)).body.data,
    ).toEqual([]);
    expect(
      (await buyer.get(state).expect(200)).body.data.activeCommentStatus,
    ).toBe('pending');
    const ownPage = await buyer
      .get(comments + '?page=1&pageSize=1')
      .expect(200);
    expect(ownPage.body.meta).toMatchObject({ totalItems: 1, totalPages: 1 });
    expect(ownPage.body.data).toMatchObject([
      {
        id: created.id,
        content: created.content,
        status: 'pending',
        product: { id: productId, slug: productId },
      },
    ]);
    const emptyPage = await buyer
      .get(comments + '?page=2&pageSize=1')
      .expect(200);
    expect(emptyPage.body.meta.totalItems).toBe(1);
    expect(emptyPage.body.data).toEqual([]);
    expect((await other.get(comments).expect(200)).body.data).toEqual([]);
    await other.put(path).send({ content: 'Foreign edit' }).expect(404);
    await other.delete(path).expect(404);

    async function moderate(status: 'approved' | 'rejected' | 'hidden') {
      await pool.query(
        `UPDATE comments SET status = $2, moderation_reason = 'Fixture moderation',
           moderated_at = now(), moderated_by_user_id = (SELECT id FROM users WHERE role = 'admin' LIMIT 1)
         WHERE id = $1`,
        [created.id, status],
      );
    }
    await moderate('approved');
    const published = await request(app).get(publicComments).expect(200);
    expect(published.body.data).toMatchObject([{ content: created.content }]);
    expect(published.body.data[0]).not.toHaveProperty('moderationReason');
    await buyer.delete(path).expect(409);
    await buyer.put(path).send({ content: created.content }).expect(200);
    expect(
      (await request(app).get(publicComments).expect(200)).body.data,
    ).toHaveLength(1);
    const edited = await buyer
      .put(path)
      .send({ content: 'Edited feedback.' })
      .expect(200);
    expect(edited.body.data).toMatchObject({
      status: 'pending',
      content: 'Edited feedback.',
      moderationReason: null,
    });
    expect(
      (await request(app).get(publicComments).expect(200)).body.data,
    ).toEqual([]);

    await moderate('approved');
    await moderate('hidden');
    await buyer
      .put(path)
      .send({ content: 'Cannot edit hidden feedback' })
      .expect(409);
    await moderate('rejected');
    const rejected = await buyer.get(comments).expect(200);
    expect(rejected.body.data).toMatchObject([
      { status: 'rejected', moderationReason: 'Fixture moderation' },
    ]);
    await buyer
      .put(path)
      .send({ content: 'Cannot edit rejected feedback' })
      .expect(409);
    await buyer.delete(path).expect(409);
    const replacement = await buyer.post(comments).send(input).expect(201);
    await buyer.delete(`${comments}/${replacement.body.data.id}`).expect(200);
    expect((await buyer.get(comments).expect(200)).body.data).toHaveLength(1);
    expect(
      (await buyer.get(state).expect(200)).body.data.activeCommentStatus,
    ).toBeNull();
  });

  it('checks delivered order ownership and contents before awarding a badge or accepting a rating', async () => {
    const [buyer, other, productId, differentProduct] = await Promise.all([
      identity(),
      identity(),
      product(3),
      product(4),
    ]);
    const ratings = '/api/v1/users/me/ratings';
    const rate = `${ratings}/${productId}`;
    const state = `/api/v1/users/me/feedback/products/${productId}`;
    const address = await createAddress(buyer);
    const added = await buyer
      .post(cart + '/items')
      .send({ productId, quantity: 1 })
      .expect(200);
    const order = await buyer
      .post(orders)
      .set('Idempotency-Key', randomUUID())
      .send({
        addressId: address.body.data.id,
        cartVersion: added.body.data.version,
      })
      .expect(201);

    for (const score of [0, 6, 4.5, '4'])
      await buyer.put(rate).send({ score }).expect(400);
    await buyer.put(rate).send({ score: 4, ratingAverage: 4 }).expect(400);
    const pending = await buyer.put(rate).send({ score: 4 }).expect(403);
    expect(pending.body.error.code).toBe('RATING_REQUIRES_DELIVERY');
    expect(
      (await buyer.get(state).expect(200)).body.data.isVerifiedPurchase,
    ).toBe(false);

    await pool.query("UPDATE orders SET status = 'delivered' WHERE id = $1", [
      order.body.data.id,
    ]);
    await other.put(rate).send({ score: 4 }).expect(403);
    await buyer
      .put(`${ratings}/${differentProduct}`)
      .send({ score: 4 })
      .expect(403);
    const comment = await buyer
      .post('/api/v1/users/me/comments')
      .send({ productId, content: 'Verified feedback.' })
      .expect(201);
    expect(comment.body.data.isVerifiedPurchase).toBe(true);

    const concurrent = await Promise.all([
      buyer.put(rate).send({ score: 5 }),
      buyer.put(rate).send({ score: 5 }),
    ]);
    expect(concurrent.map(({ status }) => status)).toEqual([200, 200]);
    expect(concurrent[0]!.body.data.id).toBe(concurrent[1]!.body.data.id);
    const updated = await buyer.put(rate).send({ score: 2 }).expect(200);
    expect(updated.body.data.id).toBe(concurrent[0]!.body.data.id);
    expect((await buyer.get(state).expect(200)).body.data).toMatchObject({
      rating: { score: 2 },
      isVerifiedPurchase: true,
    });
    const ownRatings = await buyer.get(ratings + '?pageSize=1').expect(200);
    expect(ownRatings.body.meta.totalItems).toBe(1);
    expect(ownRatings.body.data).toMatchObject([
      { score: 2, canRate: true, product: { id: productId, slug: productId } },
    ]);
    expect((await other.get(ratings).expect(200)).body.data).toEqual([]);
    const detail = await request(app)
      .get(`/api/v1/products/${productId}`)
      .expect(200);
    expect(detail.body.data).toMatchObject({
      ratingAverage: 2,
      ratingCount: 1,
      ratingDistribution: [0, 1, 0, 0, 0],
    });

    await pool.query('UPDATE products SET is_active = false WHERE id = $1', [
      productId,
    ]);
    await buyer.put(rate).send({ score: 3 }).expect(404);
    expect((await buyer.get(ratings).expect(200)).body.data).toMatchObject([
      { score: 2, canRate: false, product: { slug: null } },
    ]);
  });
});
