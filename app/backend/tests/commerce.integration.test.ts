import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import {
  LocalProductMedia,
  MAX_PRODUCT_IMAGE_BYTES,
} from '../src/shared/storage/product-media.ts';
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
  let mediaDirectory: string | undefined;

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
    const uploadRoot = fileURLToPath(new URL('../uploads/', import.meta.url));
    await mkdir(uploadRoot, { recursive: true });
    mediaDirectory = await mkdtemp(join(uploadRoot, 'integration-'));
    app = createApp(config, logger, {
      pool,
      productMedia: new LocalProductMedia(mediaDirectory),
    });
  });

  afterAll(async () => {
    await pool?.end();
    try {
      if (hasSchema) await root.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await root?.end();
      if (mediaDirectory)
        await rm(mediaDirectory, { recursive: true, force: true });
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

  it('enforces category hierarchy, visibility, safe deletion and audit filters', async () => {
    const [admin, buyer] = await Promise.all([identity('admin'), identity()]);
    const path = '/api/v1/admin/categories';
    const slug = 'category-' + randomUUID();
    const input = {
      name: 'Root fixture',
      slug,
      description: '',
      parentId: null,
      sortOrder: 3,
    };
    await buyer.get(path).expect(403);
    await buyer.post(path).send(input).expect(403);
    const root = (await admin.post(path).send(input).expect(201)).body.data;
    const child = (
      await admin
        .post(path)
        .send({ ...input, slug: slug + '-child', parentId: root.id })
        .expect(201)
    ).body.data;
    await admin.post(path).send(input).expect(409);
    await admin
      .put(path + '/' + root.id)
      .send({ ...input, parentId: child.id, revision: root.revision })
      .expect(409);
    const listing = await admin
      .get(path + '?q=' + slug + '&pageSize=1')
      .expect(200);
    expect(listing.body.meta.totalItems).toBe(2);
    expect(listing.body.data).toHaveLength(1);
    const statusPath = path + '/' + root.id + '/status';
    await admin
      .patch(statusPath)
      .send({ status: 'deleted', revision: root.revision })
      .expect(409);
    const hidden = (
      await admin
        .patch(statusPath)
        .send({ status: 'inactive', revision: root.revision })
        .expect(200)
    ).body.data;
    await request(app)
      .get('/api/v1/categories/' + child.slug)
      .expect(404);
    await admin
      .patch(statusPath)
      .send({ status: 'active', revision: root.revision })
      .expect(409);
    const restored = (
      await admin
        .patch(statusPath)
        .send({ status: 'active', revision: hidden.revision })
        .expect(200)
    ).body.data;
    await request(app)
      .get('/api/v1/categories/' + child.slug)
      .expect(200);
    await admin
      .patch(path + '/' + child.id + '/status')
      .send({ status: 'deleted', revision: child.revision })
      .expect(200);
    const activeProductId = await product(1);
    await pool.query('UPDATE products SET category_id=$1 WHERE id=$2', [
      root.id,
      activeProductId,
    ]);
    const affected = await admin.get(`${path}/${root.id}/products`).expect(200);
    expect(affected.body.meta.totalItems).toBe(1);
    expect(affected.body.data[0].id).toBe(activeProductId);
    await admin
      .patch(statusPath)
      .send({ status: 'deleted', revision: restored.revision })
      .expect(409);
    await pool.query('UPDATE products SET is_active=false WHERE id=$1', [
      activeProductId,
    ]);
    await admin
      .patch(statusPath)
      .send({ status: 'deleted', revision: restored.revision })
      .expect(200);
    const logs = '/api/v1/admin/audit-logs';
    await buyer.get(logs).expect(403);
    const result = await admin
      .get(
        logs +
          '?action=category.deleted&resource=category&resourceId=' +
          root.id,
      )
      .expect(200);
    expect(result.body.meta.totalItems).toBe(1);
    expect(result.body.data[0]).toMatchObject({
      action: 'category.deleted',
      resourceId: root.id,
    });
    expect(result.body.data[0].requestId).toBeTruthy();
    await admin.get(logs + '?from=2026-12-30&to=2026-01-01').expect(400);
    await admin.post(logs).send({}).expect(404);
  });

  it('suspends and reactivates customers without exposing credentials or mutating administrators', async () => {
    const [admin, buyer] = await Promise.all([identity('admin'), identity()]);
    const me = (await buyer.get('/api/v1/users/me').expect(200)).body.data;
    const userId = me.user?.id ?? me.id;
    const path = '/api/v1/admin/users';
    const found = await admin.get(path + '?q=' + userId).expect(200);
    const user = found.body.data[0];
    expect(user.id).toBe(userId);
    expect(Object.keys(user).sort()).toEqual(
      [
        'id',
        'username',
        'mobile',
        'email',
        'status',
        'isVerified',
        'createdAt',
        'revision',
        'orderCount',
      ].sort(),
    );
    await buyer.get(path).expect(403);
    const refresh = tokens.createRefreshToken();
    await pool.query(
      `INSERT INTO refresh_tokens(id,user_id,family_id,token_hash,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 hour')`,
      [refresh.id, userId, randomUUID(), refresh.hash],
    );
    const statusPath = path + '/' + userId + '/status';
    const suspended = (
      await admin
        .patch(statusPath)
        .send({ status: 'suspended', revision: user.revision })
        .expect(200)
    ).body.data;
    expect(
      (
        await pool.query('SELECT revoked_at FROM refresh_tokens WHERE id=$1', [
          refresh.id,
        ])
      ).rows[0].revoked_at,
    ).not.toBeNull();
    await buyer.get('/api/v1/cart').expect(401);
    await admin
      .patch(statusPath)
      .send({ status: 'active', revision: user.revision })
      .expect(409);
    await admin
      .patch(statusPath)
      .send({ status: 'active', revision: suspended.revision })
      .expect(200);
    const adminId = (
      await pool.query<{ id: string }>(
        "SELECT id FROM users WHERE role='admin' LIMIT 1",
      )
    ).rows[0]!.id;
    await admin
      .patch(path + '/' + adminId + '/status')
      .send({ status: 'suspended', revision: user.revision })
      .expect(404);
    const events = await admin
      .get('/api/v1/admin/audit-logs?resource=user&resourceId=' + userId)
      .expect(200);
    expect(
      events.body.data.map((event: { action: string }) => event.action),
    ).toEqual(['user.reactivated', 'user.suspended']);
  });

  it('manages order transitions atomically, restores stock once and records history and audit', async () => {
    const [admin, buyer, id] = await Promise.all([
      identity('admin'),
      identity(),
      product(5),
    ]);
    const address = (await createAddress(buyer)).body.data;
    const cartResult = await buyer
      .post(cart + '/items')
      .send({ productId: id, quantity: 2 })
      .expect(200);
    const order = (
      await buyer
        .post(orders)
        .set('Idempotency-Key', randomUUID())
        .send({
          addressId: address.id,
          cartVersion: cartResult.body.data.version,
        })
        .expect(201)
    ).body.data;
    const base = '/api/v1/admin/orders';
    const path = base + '/' + order.id;
    await buyer.get(path).expect(403);
    const list = await admin.get(base + '?q=' + order.orderNumber).expect(200);
    expect(list.body.meta.totalItems).toBe(1);
    const details = (await admin.get(path).expect(200)).body.data;
    expect(details.allowedTransitions).toEqual(['confirmed', 'cancelled']);
    await admin
      .patch(path + '/status')
      .send({
        previousStatus: 'pending_confirmation',
        status: 'shipped',
        reason: '',
      })
      .expect(409);
    await admin
      .patch(path + '/status')
      .send({
        previousStatus: 'pending_confirmation',
        status: 'cancelled',
        reason: '',
      })
      .expect(400);
    const transition = (previousStatus: string, status: string, reason = '') =>
      admin.patch(path + '/status').send({ previousStatus, status, reason });
    await transition('pending_confirmation', 'confirmed').expect(200);
    await transition('confirmed', 'processing').expect(200);
    await transition('processing', 'shipped').expect(200);
    await transition('shipped', 'delivered').expect(200);
    await transition('delivered', 'return_requested', 'Fixture return').expect(
      200,
    );
    const responses = await Promise.all([
      transition('return_requested', 'returned', 'Fixture return'),
      transition('return_requested', 'returned', 'Fixture return'),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stock(id)).toBe(5);
    const final = (await admin.get(path).expect(200)).body.data;
    expect(final.history.at(-1)).toMatchObject({
      status: 'returned',
      reason: 'Fixture return',
    });
    expect(final.items[0].quantity).toBe(2);
    const logs = await admin
      .get(
        '/api/v1/admin/audit-logs?action=order.status_changed&resourceId=' +
          order.id,
      )
      .expect(200);
    expect(logs.body.meta.totalItems).toBe(6);
    const beforeOrder = await admin
      .get(
        `/api/v1/admin/audit-logs?resource=order&resourceId=${order.id}&to=2000-01-01`,
      )
      .expect(200);
    expect(beforeOrder.body.meta.totalItems).toBe(0);
  });

  it('authorizes image uploads, validates signatures and limits, reorders the storefront, audits and removes files safely', async () => {
    const [admin, buyer] = await Promise.all([identity('admin'), identity()]);
    const id = await product(5);
    const foreignId = await product(3);
    const path = `/api/v1/admin/products/${id}/images`;
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL5sAAAAASUVORK5CYII=',
      'base64',
    );
    const upload = (
      revision: string,
      buffer = png,
      name = 'pet.png',
      contentType = 'image/png',
      altText = 'Pet test image',
    ) =>
      admin
        .post(path)
        .field('revision', revision)
        .field('altText', altText)
        .attach('image', buffer, { filename: name, contentType });
    const initial = (await admin.get(path).expect(200)).body.data;
    expect(initial.images).toEqual([]);
    await request(app).get(path).expect(401);
    await buyer.get(path).expect(403);
    await buyer.post(path).send({}).expect(403);
    await admin.post(path).send({ revision: initial.revision }).expect(400);
    await upload(initial.revision, Buffer.from('<svg/>')).expect(415);
    await upload(initial.revision, png, 'pet.jpeg', 'image/jpeg').expect(415);
    await upload(
      initial.revision,
      Buffer.alloc(MAX_PRODUCT_IMAGE_BYTES + 1),
    ).expect(413);
    await upload(
      initial.revision,
      Buffer.alloc(MAX_PRODUCT_IMAGE_BYTES + 32 * 1024),
    ).expect(413);
    await admin
      .post(path)
      .field('revision', initial.revision)
      .field('altText', '')
      .attach('image', png, 'pet.png')
      .attach('image', png, 'pet.png')
      .expect(400);
    expect(await readdir(mediaDirectory!)).toEqual([]);

    const first = (await upload(initial.revision).expect(201)).body.data;
    expect(first.images[0]).toMatchObject({
      isPrimary: true,
      sortOrder: 0,
      altText: 'Pet test image',
    });
    const firstImage = first.images[0];
    expect(firstImage.storageKey).toMatch(/^uploads\/[a-f0-9-]+\.png$/);
    await upload(initial.revision).expect(409);
    const race = await Promise.all([
      upload(first.revision, png, 'a.png', 'image/png', 'Second image'),
      upload(first.revision, png, 'b.png', 'image/png', 'Second image'),
    ]);
    expect(race.map((response) => response.status).sort()).toEqual([201, 409]);
    const second = race.find((response) => response.status === 201)!.body.data;
    const secondImage = second.images[1];
    const filePath = `/api/v1/media/products/${firstImage.storageKey.slice('uploads/'.length)}`;
    const media = await request(app)
      .get(filePath)
      .expect(200)
      .expect('Content-Type', /image\/png/)
      .expect('X-Content-Type-Options', 'nosniff');
    expect(media.body).toEqual(png);
    await request(app).get('/api/v1/media/products/..%2fpet.png').expect(404);
    await request(app).get('/api/v1/media/products/pet.svg').expect(404);
    await admin
      .put(`${path}/order`)
      .send({
        revision: second.revision,
        ids: [secondImage.id, secondImage.id],
      })
      .expect(400);
    await admin
      .put(`${path}/order`)
      .send({ revision: second.revision, ids: [secondImage.id, foreignId] })
      .expect(400);
    await admin
      .delete(`${path}/${foreignId}`)
      .send({ revision: second.revision })
      .expect(404);
    const ordered = (
      await admin
        .put(`${path}/order`)
        .send({
          revision: second.revision,
          ids: [secondImage.id, firstImage.id],
        })
        .expect(200)
    ).body.data;
    expect(
      ordered.images.map(
        (image: { id: string; isPrimary: boolean; sortOrder: number }) => [
          image.id,
          image.isPrimary,
          image.sortOrder,
        ],
      ),
    ).toEqual([
      [secondImage.id, true, 0],
      [firstImage.id, false, 1],
    ]);
    const detail = (
      await request(app).get(`/api/v1/products/${id}`).expect(200)
    ).body.data;
    expect(
      detail.images.map((image: { storageKey: string }) => image.storageKey),
    ).toEqual([secondImage.storageKey, firstImage.storageKey]);
    expect(detail.image.storageKey).toBe(secondImage.storageKey);
    await admin
      .delete(`${path}/${firstImage.id}`)
      .send({ revision: second.revision })
      .expect(409);
    let state = ordered;
    for (let index = 2; index < 8; index++)
      state = (await upload(state.revision).expect(201)).body.data;
    await upload(state.revision).expect(409);
    expect(await readdir(mediaDirectory!)).toHaveLength(8);
    const removed = (
      await admin
        .delete(`${path}/${secondImage.id}`)
        .send({ revision: state.revision })
        .expect(200)
    ).body.data;
    expect(removed.images[0]).toMatchObject({
      id: firstImage.id,
      isPrimary: true,
      sortOrder: 0,
    });
    await request(app)
      .get(
        `/api/v1/media/products/${secondImage.storageKey.slice('uploads/'.length)}`,
      )
      .expect(404);
    expect(await readdir(mediaDirectory!)).toHaveLength(7);
    const audit = await pool.query<{ action: string }>(
      'SELECT action FROM audit_logs WHERE resource_id = $1 AND action LIKE $2 ORDER BY created_at',
      [id, 'product.image.%'],
    );
    expect(audit.rows.map(({ action }) => action)).toEqual([
      ...Array(2).fill('product.image.uploaded'),
      'product.image.reordered',
      ...Array(6).fill('product.image.uploaded'),
      'product.image.removed',
    ]);
  });

  it('cleans up an uploaded file when the database mutation fails', async () => {
    const admin = await identity('admin');
    const id = await product(3);
    const path = `/api/v1/admin/products/${id}/images`;
    const initial = (await admin.get(path).expect(200)).body.data;
    const before = await readdir(mediaDirectory!);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL5sAAAAASUVORK5CYII=',
      'base64',
    );
    await pool.query(
      `CREATE FUNCTION reject_image_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action = 'product.image.uploaded' THEN RAISE EXCEPTION 'fixture rollback'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_test_image_audit BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION reject_image_audit();`,
    );
    try {
      await admin
        .post(path)
        .field('revision', initial.revision)
        .field('altText', '')
        .attach('image', png, { filename: 'pet.png', contentType: 'image/png' })
        .expect(500);
      expect((await admin.get(path).expect(200)).body.data).toEqual(initial);
      expect(await readdir(mediaDirectory!)).toEqual(before);
    } finally {
      await pool.query(
        'DROP TRIGGER reject_test_image_audit ON audit_logs; DROP FUNCTION reject_image_audit();',
      );
    }
  });

  it('creates and edits products with validated catalog fields and server-only authorization', async () => {
    const [admin, buyer] = await Promise.all([identity('admin'), identity()]);
    const categoryId = randomUUID();
    const privateCategory = randomUUID();
    const hiddenChild = randomUUID();
    await pool.query(
      `INSERT INTO categories(id, name, slug, is_active, parent_id)
       VALUES ($1, 'Product Fixture', $1::uuid::text, true, NULL),
         ($2, 'Hidden Fixture', $2::uuid::text, false, NULL),
         ($3, 'Hidden Descendant', $3::uuid::text, true, $2)`,
      [categoryId, privateCategory, hiddenChild],
    );
    const path = '/api/v1/admin/products';
    const search = randomUUID();
    const input = {
      title: `Fixture Product ${search} %_`,
      slug: `fixture-${search}`,
      description: '  Product notes.  ',
      categoryId,
      priceToman: '9223372036854775807',
      stockQuantity: 4,
      isFeatured: true,
    };

    await request(app).get(path).expect(401);
    await buyer.get(path).expect(403);
    await buyer.post(path).send(input).expect(403);
    await admin.get(path + '?status=unknown').expect(400);
    for (const invalid of [
      { priceToman: '9223372036854775808' },
      { priceToman: '-1' },
      { priceToman: 10 },
      { stockQuantity: 2147483648 },
      { stockQuantity: 0.5 },
      { slug: '../fixture' },
      { title: '  ' },
      { ratingAverage: 5 },
    ]) {
      await admin
        .post(path)
        .send({ ...input, ...invalid })
        .expect(400);
    }
    await admin
      .post(path)
      .send({ ...input, categoryId: hiddenChild })
      .expect(409);
    const submissions = await Promise.all([
      admin.post(path).send(input),
      admin.post(path).send({ ...input, slug: input.slug.toUpperCase() }),
    ]);
    expect(submissions.map(({ status }) => status).sort()).toEqual([201, 409]);
    const created = submissions.find(({ status }) => status === 201)!;
    const conflict = submissions.find(({ status }) => status === 409)!;
    expect(conflict.body.error.code).toBe('PRODUCT_SLUG_CONFLICT');
    const item = created.body.data;
    expect(item).toMatchObject({
      category: { id: categoryId, isAvailable: true },
      title: input.title,
      stockQuantity: 4,
      priceToman: input.priceToman,
      isFeatured: true,
      description: 'Product notes.',
      status: 'active',
    });
    const detailPath = `${path}/${item.id}`;
    await buyer
      .put(detailPath)
      .send({ ...input, revision: item.revision })
      .expect(403);
    await buyer
      .patch(detailPath + '/visibility')
      .send({ isActive: false, revision: item.revision })
      .expect(403);
    const publicPath = `/api/v1/products/${input.slug}`;
    const publicProduct = await request(app).get(publicPath).expect(200);
    expect(publicProduct.body.data.priceToman).toBe(input.priceToman);

    const edited = await admin
      .put(detailPath)
      .send({
        ...input,
        priceToman: '15000',
        stockQuantity: 0,
        revision: item.revision,
      })
      .expect(200);
    expect(edited.body.data).toMatchObject({
      priceToman: '15000',
      stockQuantity: 0,
      status: 'active',
    });
    await admin
      .put(detailPath)
      .send({ ...input, revision: item.revision })
      .expect(409);
    const page = await admin
      .get(path)
      .query({ q: '%_', status: 'active', pageSize: 1 })
      .expect(200);
    expect(page.body.meta).toMatchObject({ totalItems: 1, totalPages: 1 });
    expect(page.body.data).toMatchObject([
      { id: item.id, priceToman: '15000' },
    ]);
    expect(
      (
        await admin
          .get(path)
          .query({ q: search, page: 2, pageSize: 1 })
          .expect(200)
      ).body.data,
    ).toEqual([]);
    expect(
      (await request(app).get(publicPath).expect(200)).body.data,
    ).toMatchObject({
      priceToman: '15000',
      isInStock: false,
    });
    const audit = await pool.query(
      'SELECT action, metadata, request_id FROM audit_logs WHERE resource_type = $1 AND resource_id = $2 ORDER BY created_at',
      ['product', item.id],
    );
    expect(audit.rows).toMatchObject([
      {
        action: 'product.created',
        request_id: created.headers['x-request-id'],
      },
      {
        action: 'product.updated',
        request_id: edited.headers['x-request-id'],
        metadata: {
          from: { priceToman: input.priceToman, stockQuantity: 4 },
          to: { priceToman: '15000', stockQuantity: 0 },
        },
      },
    ]);
  });

  it('deactivates and restores products while resolving slug and legacy state conflicts', async () => {
    const admin = await identity('admin');
    const id = await product(8);
    const path = `/api/v1/admin/products/${id}`;
    const visibility = path + '/visibility';
    const publicPath = `/api/v1/products/${id}`;
    const current = (await admin.get(path).expect(200)).body.data;
    const deactivate = await admin
      .patch(visibility)
      .send({ isActive: false, revision: current.revision })
      .expect(200);
    const hidden = deactivate.body.data;
    expect(hidden.status).toBe('inactive');
    await request(app).get(publicPath).expect(404);
    await admin
      .patch(visibility)
      .send({ isActive: true, revision: current.revision })
      .expect(409);
    const input = {
      title: current.title,
      categoryId: current.category.id,
      slug: current.slug,
      description: current.description,
      priceToman: current.priceToman,
      stockQuantity: current.stockQuantity,
      isFeatured: current.isFeatured,
    };
    await admin.post('/api/v1/admin/products').send(input).expect(201);
    const collision = await admin
      .patch(visibility)
      .send({ isActive: true, revision: hidden.revision })
      .expect(409);
    expect(collision.body.error.code).toBe('PRODUCT_SLUG_CONFLICT');
    const newSlug = `restored-${id}`;
    const renamed = (
      await admin
        .put(path)
        .send({ ...input, slug: newSlug, revision: hidden.revision })
        .expect(200)
    ).body.data;
    await pool.query('UPDATE categories SET is_active = false WHERE id = $1', [
      input.categoryId,
    ]);
    const category = await admin
      .patch(visibility)
      .send({ isActive: true, revision: renamed.revision })
      .expect(409);
    expect(category.body.error.code).toBe('PRODUCT_CATEGORY_UNAVAILABLE');
    await pool.query('UPDATE categories SET is_active = true WHERE id = $1', [
      input.categoryId,
    ]);
    const softDeleted = await admin
      .delete(path)
      .send({ revision: renamed.revision })
      .expect(200);
    expect(softDeleted.body.data).toMatchObject({ id, status: 'deleted' });
    const deleted = (
      await admin
        .get('/api/v1/admin/products')
        .query({ status: 'deleted', q: newSlug })
        .expect(200)
    ).body.data[0];
    expect(deleted).toMatchObject({ id, status: 'deleted' });
    const restored = await admin
      .patch(visibility)
      .send({ isActive: true, revision: deleted.revision })
      .expect(200);
    expect(restored.body.data).toMatchObject({
      id,
      status: 'active',
      stockQuantity: 8,
    });
    expect(
      (await request(app).get(`/api/v1/products/${newSlug}`).expect(200)).body
        .data.id,
    ).toBe(id);
    const audit = await pool.query(
      `SELECT action FROM audit_logs WHERE resource_id = $1 AND action IN ('product.deactivated', 'product.restored') ORDER BY created_at`,
      [id],
    );
    expect(audit.rows).toEqual([
      { action: 'product.deactivated' },
      { action: 'product.restored' },
    ]);
  });

  it('soft deletes a product once, preserves its order and stock, and restores the same record', async () => {
    const [admin, buyer, id] = await Promise.all([
      identity('admin'),
      identity(),
      product(5),
    ]);
    const path = `/api/v1/admin/products/${id}`;
    const publicPath = `/api/v1/products/${id}`;
    const original = (await admin.get(path).expect(200)).body.data;
    const input = { revision: original.revision };
    await request(app)
      .delete(path)
      .set('Origin', origin)
      .send(input)
      .expect(401);
    await buyer.delete(path).send(input).expect(403);
    await admin.delete(path).send({}).expect(400);
    await admin
      .delete(path)
      .send({ ...input, hardDelete: true })
      .expect(400);
    await admin
      .delete('/api/v1/admin/products/' + randomUUID())
      .send(input)
      .expect(404);
    await request(app).get(publicPath).expect(200);

    const address = await createAddress(buyer);
    const addressId = address.body.data.id;
    const added = await buyer
      .post(cart + '/items')
      .send({ productId: id, quantity: 2 })
      .expect(200);
    const order = await buyer
      .post(orders)
      .set('Idempotency-Key', randomUUID())
      .send({ addressId, cartVersion: added.body.data.version })
      .expect(201);
    const orderPath = `${orders}/${order.body.data.id}`;
    const orderBefore = (await buyer.get(orderPath).expect(200)).body.data;
    const nextCart = await buyer
      .post(cart + '/items')
      .send({ productId: id, quantity: 1 })
      .expect(200);
    const stale = await admin.delete(path).send(input).expect(409);
    expect(stale.body.error.code).toBe('PRODUCT_CHANGED');

    const latest = (await admin.get(path).expect(200)).body.data;
    const attempts = await Promise.all([
      admin.delete(path).send({ revision: latest.revision }),
      admin.delete(path).send({ revision: latest.revision }),
    ]);
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    const deletion = attempts.find(({ status }) => status === 200)!;
    const deleted = deletion.body.data;
    expect(deleted).toMatchObject({ id, status: 'deleted', stockQuantity: 3 });
    expect(deleted.revision).not.toBe(latest.revision);
    const {
      rows: [stored],
    } = await pool.query(
      'SELECT is_active, deleted_at FROM products WHERE id = $1',
      [id],
    );
    expect(stored).toMatchObject({
      is_active: false,
      deleted_at: expect.any(Date),
    });
    expect(
      (
        await admin
          .delete(path)
          .send({ revision: deleted.revision })
          .expect(200)
      ).body.data,
    ).toEqual(deleted);
    const audit = await pool.query(
      `SELECT request_id, metadata FROM audit_logs
       WHERE resource_id = $1 AND action = 'product.deleted'`,
      [id],
    );
    expect(audit.rows).toMatchObject([
      {
        request_id: deletion.headers['x-request-id'],
        metadata: {
          from: { status: 'active', stockQuantity: 3 },
          to: { status: 'deleted', stockQuantity: 3 },
        },
      },
    ]);

    expect(
      (
        await admin
          .get('/api/v1/admin/products')
          .query({ q: id, status: 'deleted' })
          .expect(200)
      ).body.data,
    ).toMatchObject([{ id, status: 'deleted' }]);
    await request(app).get(publicPath).expect(404);
    expect((await buyer.get(orderPath).expect(200)).body.data).toEqual(
      orderBefore,
    );
    expect((await buyer.get(cart).expect(200)).body.data.items).toMatchObject([
      { productId: id, quantity: 1, isAvailable: false, availableQuantity: 0 },
    ]);
    await buyer
      .post(orders)
      .set('Idempotency-Key', randomUUID())
      .send({ addressId, cartVersion: nextCart.body.data.version })
      .expect(409);
    expect(await stock(id)).toBe(3);

    const restored = await admin
      .patch(path + '/visibility')
      .send({ isActive: true, revision: deleted.revision })
      .expect(200);
    expect(restored.body.data).toMatchObject({
      id,
      status: 'active',
      stockQuantity: 3,
    });
    await admin.delete(path).send({ revision: deleted.revision }).expect(409);
    await request(app).get(publicPath).expect(200);
  });

  it('rejects a product edit opened before checkout consumed stock and keeps order snapshots', async () => {
    const [admin, buyer, id] = await Promise.all([
      identity('admin'),
      identity(),
      product(3),
    ]);
    const path = `/api/v1/admin/products/${id}`;
    const original = (await admin.get(path).expect(200)).body.data;
    const address = await createAddress(buyer);
    const added = await buyer
      .post(cart + '/items')
      .send({ productId: id, quantity: 1 })
      .expect(200);
    const order = await buyer
      .post(orders)
      .set('Idempotency-Key', randomUUID())
      .send({
        addressId: address.body.data.id,
        cartVersion: added.body.data.version,
      })
      .expect(201);
    const update = {
      title: 'Updated after checkout',
      categoryId: original.category.id,
      description: original.description,
      slug: original.slug,
      priceToman: '200',
      stockQuantity: original.stockQuantity,
      isFeatured: original.isFeatured,
    };
    const stale = await admin
      .put(path)
      .send({ ...update, revision: original.revision })
      .expect(409);
    expect(stale.body.error.code).toBe('PRODUCT_CHANGED');
    const latest = (await admin.get(path).expect(200)).body.data;
    expect(latest.stockQuantity).toBe(2);
    await admin
      .put(path)
      .send({
        ...update,
        stockQuantity: latest.stockQuantity,
        revision: latest.revision,
      })
      .expect(200);
    const snapshots = await pool.query(
      'SELECT product_title, unit_price_amount::text FROM order_items WHERE order_id = $1',
      [order.body.data.id],
    );
    expect(snapshots.rows).toEqual([
      { product_title: original.title, unit_price_amount: original.priceToman },
    ]);
  });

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

    async function moderate(
      id: string,
      status: 'approved' | 'rejected' | 'hidden',
    ) {
      const queue = await admin
        .get(`/api/v1/admin/comments?product=${productId}`)
        .expect(200);
      const current = queue.body.data.find(
        (item: { id: string }) => item.id === id,
      );
      await admin
        .patch(`/api/v1/admin/comments/${id}`)
        .send({
          status,
          reason: '  Fixture moderation  ',
          revision: current.revision,
        })
        .expect(200);
    }
    await moderate(created.id, 'approved');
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

    await moderate(created.id, 'approved');
    await moderate(created.id, 'hidden');
    await buyer
      .put(path)
      .send({ content: 'Cannot edit hidden feedback' })
      .expect(409);
    const newComment = await buyer.post(comments).send(input).expect(201);
    await moderate(newComment.body.data.id, 'rejected');
    const rejectedPath = `${comments}/${newComment.body.data.id}`;
    const rejected = await buyer.get(comments).expect(200);
    expect(rejected.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          status: 'rejected',
          moderationReason: 'Fixture moderation',
        }),
        expect.objectContaining({
          status: 'hidden',
          moderationReason: 'Fixture moderation',
        }),
      ]),
    );
    await buyer
      .put(rejectedPath)
      .send({ content: 'Cannot edit rejected feedback' })
      .expect(409);
    await buyer.delete(rejectedPath).expect(409);
    const replacement = await buyer.post(comments).send(input).expect(201);
    await buyer.delete(`${comments}/${replacement.body.data.id}`).expect(200);
    expect((await buyer.get(comments).expect(200)).body.data).toHaveLength(2);
    expect(
      (await buyer.get(state).expect(200)).body.data.activeCommentStatus,
    ).toBeNull();
  });

  it('protects the moderation queue and audits only successful decisions', async () => {
    const [buyer, other, admin, productId, otherProduct] = await Promise.all([
      identity(),
      identity(),
      identity('admin'),
      product(4),
      product(2),
    ]);
    const customerComments = '/api/v1/users/me/comments';
    const queuePath = '/api/v1/admin/comments';
    const overviewPath = '/api/v1/admin/overview';
    await request(app).get(overviewPath).expect(401);
    await request(app).get(queuePath).expect(401);
    await buyer.get(overviewPath).expect(403);
    await buyer.get(queuePath).expect(403);
    await admin.get(queuePath + '?status=deleted').expect(400);

    const content = 'Initial review';
    const first = await buyer
      .post(customerComments)
      .send({ productId, content })
      .expect(201);
    await other.post(customerComments).send({ productId, content }).expect(201);
    await buyer
      .post(customerComments)
      .send({ productId: otherProduct, content })
      .expect(201);
    const id = first.body.data.id as string;
    const moderatePath = `${queuePath}/${id}`;
    const query = `${queuePath}?status=pending&product=${productId}`;
    const queue = await admin.get(query + '&pageSize=1').expect(200);
    expect(queue.body.meta).toMatchObject({ totalItems: 2, totalPages: 2 });
    const secondPage = await admin
      .get(query + '&pageSize=1&page=2')
      .expect(200);
    expect(secondPage.body.data[0].id).not.toBe(queue.body.data[0].id);
    const initial = await admin.get(query).expect(200);
    const comment = initial.body.data.find(
      (item: { id: string }) => item.id === id,
    );
    expect(comment).toMatchObject({
      status: 'pending',
      product: { id: productId },
    });
    expect(comment).not.toHaveProperty('mobile');
    expect(comment).not.toHaveProperty('email');
    const titleFilter = await admin
      .get(queuePath + '?status=pending&product=fixture%20product')
      .expect(200);
    expect(titleFilter.body.data).toEqual(expect.arrayContaining([comment]));
    const decision = { status: 'approved', revision: comment.revision };
    await buyer.patch(moderatePath).send(decision).expect(403);
    await admin
      .patch(moderatePath)
      .send({ ...decision, reason: 'x'.repeat(2001) })
      .expect(400);
    await admin
      .patch(moderatePath)
      .send({ ...decision, status: 'pending' })
      .expect(400);
    await admin
      .patch(moderatePath)
      .send({ ...decision, status: 'hidden' })
      .expect(409);

    await buyer
      .put(`${customerComments}/${id}`)
      .send({ content: 'Edited while under review' })
      .expect(200);
    const stale = await admin.patch(moderatePath).send(decision).expect(409);
    expect(stale.body.error.code).toBe('COMMENT_CHANGED');
    const edited = (await admin.get(query).expect(200)).body.data.find(
      (item: { id: string }) => item.id === id,
    );
    expect(edited.content).toBe('Edited while under review');
    const results = await Promise.all([
      admin
        .patch(moderatePath)
        .send({ ...decision, revision: edited.revision }),
      admin
        .patch(moderatePath)
        .send({ status: 'rejected', revision: edited.revision }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const success = results.find(({ status }) => status === 200)!;
    const status = success.body.data.status as string;
    const { rows } = await pool.query(
      `SELECT log.action, log.metadata, log.request_id, log.actor_user_id, comment.moderated_by_user_id
       FROM audit_logs log JOIN comments comment ON log.resource_id = comment.id
       WHERE log.resource_type = 'comment' AND log.resource_id = $1`,
      [id],
    );
    expect(rows).toMatchObject([
      {
        action: `comment.${status}`,
        metadata: { from: 'pending', to: status },
        request_id: success.headers['x-request-id'],
        actor_user_id: rows[0].moderated_by_user_id,
      },
    ]);
    expect(rows[0].actor_user_id).toBeTruthy();

    const publicComments = await request(app)
      .get(`/api/v1/products/${productId}/comments`)
      .expect(200);
    expect(publicComments.body.data).toHaveLength(
      status === 'approved' ? 1 : 0,
    );
    const overview = await admin.get(overviewPath).expect(200);
    expect(overview.body.data).toMatchObject({
      productCount: expect.any(Number),
      lowStockProductCount: expect.any(Number),
      pendingOrderCount: expect.any(Number),
      pendingCommentCount: expect.any(Number),
      recentModeration: expect.arrayContaining([
        expect.objectContaining({ status, productTitle: 'Fixture product' }),
      ]),
    });

    const deleted = (await admin.get(query).expect(200)).body.data[0];
    await other.delete(`${customerComments}/${deleted.id}`).expect(200);
    await admin
      .patch(`${queuePath}/${deleted.id}`)
      .send({ ...decision, revision: deleted.revision })
      .expect(404);
    expect((await admin.get(query).expect(200)).body.data).toEqual([]);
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
