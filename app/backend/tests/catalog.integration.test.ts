import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnvironment } from '../src/config/environment.ts';
import { createDatabasePool } from '../src/shared/database/database.ts';
import { runMigrations } from '../src/shared/database/migrate.ts';
import { runSeeds } from '../src/shared/database/seed.ts';
import { createLogger } from '../src/shared/logging/logger.ts';

const databaseUrl = process.env.TEST_DATABASE_URL;
if (
  databaseUrl &&
  !decodeURIComponent(new URL(databaseUrl).pathname).endsWith('_test')
) {
  throw new Error('TEST_DATABASE_URL must target a database ending in _test.');
}

describe.skipIf(!databaseUrl)('public catalog API', () => {
  const logger = createLogger('silent');
  const rootId = randomUUID();
  const childId = randomUUID();
  const hiddenId = randomUUID();
  const hiddenChildId = randomUUID();
  const deletedCategoryId = randomUUID();
  const suffix = rootId.slice(0, 8);
  const root = `catalog-root-${suffix}`;
  const child = `catalog-child-${suffix}`;
  const hidden = `catalog-hidden-${suffix}`;
  const hiddenChild = `catalog-hidden-child-${suffix}`;
  const deletedCategory = `catalog-deleted-category-${suffix}`;
  const first = `catalog-first-${suffix}`;
  const second = `catalog-second-${suffix}`;
  const literal = `catalog-literal-${suffix}`;
  const privateProduct = `catalog-private-${suffix}`;
  const inactiveProduct = `catalog-inactive-${suffix}`;
  const deletedProduct = `catalog-deleted-${suffix}`;
  let pool: Pool;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    const config = parseEnvironment({
      NODE_ENV: 'test',
      DATABASE_URL: databaseUrl,
      WEB_ORIGIN: 'http://localhost:3000',
      COOKIE_SECRET: 'catalog-test-cookie-secret-at-least-32-characters',
      SMS_PROVIDER: 'fake',
    });
    pool = createDatabasePool(config, logger);
    await runMigrations(
      pool,
      fileURLToPath(new URL('../migrations/', import.meta.url)),
    );
    await runSeeds(pool, fileURLToPath(new URL('../seeds/', import.meta.url)));
    await pool.query(
      `INSERT INTO categories(id, name, slug, parent_id, is_active, deleted_at) VALUES
         ($1, 'Catalog root', $2, NULL, true, NULL),
         ($3, 'Catalog child', $4, $1, true, NULL),
         ($5, 'Hidden root', $6, NULL, false, NULL),
         ($7, 'Hidden child', $8, $5, true, NULL),
         ($9, 'Deleted root', $10, NULL, false, now())`,
      [
        rootId,
        root,
        childId,
        child,
        hiddenId,
        hidden,
        hiddenChildId,
        hiddenChild,
        deletedCategoryId,
        deletedCategory,
      ],
    );
    await pool.query(
      `INSERT INTO products(category_id, title, slug, description, price_amount, stock_quantity, is_featured, is_active, deleted_at) VALUES
         ($1, $2, $3, 'Filter example', 120, 1, true, true, NULL),
         ($1, 'Second product', $4, 'Catalog description', 9007199254740993, 0, false, true, NULL),
         ($1, 'Literal 10% field', $5, '', 50, 150, false, true, NULL),
         ($6, 'Hidden ancestry', $7, '', 25, 3, true, true, NULL),
         ($1, 'Inactive product', $8, '', 30, 2, true, false, NULL),
         ($1, 'Deleted product', $9, '', 40, 2, true, false, now())`,
      [
        childId,
        '\u06a9\u06cc\u062a \u0628\u0627\u0632\u06cc',
        first,
        second,
        literal,
        hiddenChildId,
        privateProduct,
        inactiveProduct,
        deletedProduct,
      ],
    );
    app = createApp(config, logger, { pool });
  });

  afterAll(async () => {
    if (!pool) return;
    try {
      await pool.query(
        'DELETE FROM products WHERE category_id = ANY($1::uuid[])',
        [[childId, hiddenChildId]],
      );
      await pool.query('DELETE FROM categories WHERE id = ANY($1::uuid[])', [
        [childId, hiddenChildId],
      ]);
      await pool.query('DELETE FROM categories WHERE id = ANY($1::uuid[])', [
        [rootId, hiddenId, deletedCategoryId],
      ]);
    } finally {
      await pool.end();
    }
  });

  it('only exposes categories reachable from public roots', async () => {
    const response = await request(app)
      .get('/api/v1/categories')
      .query({ pageSize: 100 })
      .expect(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slug: root, parentId: null }),
        expect.objectContaining({ slug: child, parentId: rootId }),
      ]),
    );
    const slugs = response.body.data.map(({ slug }: { slug: string }) => slug);
    for (const slug of [hidden, hiddenChild, deletedCategory]) {
      expect(slugs).not.toContain(slug);
    }
    const category = await request(app)
      .get(`/api/v1/categories/${child}`)
      .expect(200);
    expect(category.body.data.categoryPath).toMatchObject([
      { slug: root },
      { slug: child },
    ]);
    const parent = await request(app)
      .get(`/api/v1/categories/${root}`)
      .expect(200);
    expect(parent.body.data.children).toMatchObject([{ slug: child }]);
    await request(app).get(`/api/v1/categories/${hiddenChild}`).expect(404);
    await request(app)
      .get(`/api/v1/categories/${deletedCategory}/products`)
      .expect(404);
  });

  it('applies descendant category filters, availability, pricing, ordering and pagination', async () => {
    const page = await request(app)
      .get(`/api/v1/categories/${root}/products`)
      .query({ page: 2, pageSize: 1, sort: 'price-asc' })
      .expect(200);
    expect(page.body.meta).toEqual({
      page: 2,
      pageSize: 1,
      totalItems: 3,
      totalPages: 3,
    });
    expect(page.body.data).toEqual([
      expect.objectContaining({
        slug: first,
        priceToman: '120',
        isInStock: true,
      }),
    ]);
    const filtered = await request(app)
      .get('/api/v1/products')
      .query({
        category: root,
        availability: 'out-of-stock',
        minPrice: '9007199254740993',
        sort: 'price-desc',
      })
      .expect(200);
    expect(filtered.body.data).toEqual([
      expect.objectContaining({
        slug: second,
        priceToman: '9007199254740993',
        isInStock: false,
      }),
    ]);
    const beyond = await request(app)
      .get('/api/v1/products')
      .query({ category: root, page: 500 })
      .expect(200);
    expect(beyond.body.data).toEqual([]);
    expect(beyond.body.meta.totalItems).toBe(3);
  });

  it('normalizes Persian search and treats wildcard characters literally', async () => {
    const search = await request(app)
      .get('/api/v1/products')
      .query({
        category: root,
        q: '\u0643\u064a\u062a\u200c \u0628\u0627\u0632\u064a',
        featured: '1',
      })
      .expect(200);
    expect(search.body.data).toEqual([
      expect.objectContaining({ slug: first }),
    ]);

    const wildcard = await request(app)
      .get('/api/v1/products')
      .query({ category: root, q: '10%' })
      .expect(200);
    expect(wildcard.body.data).toEqual([
      expect.objectContaining({ slug: literal }),
    ]);

    const description = await request(app)
      .get('/api/v1/products')
      .query({ category: root, q: 'Catalog description' })
      .expect(200);
    expect(description.body.data).toEqual([
      expect.objectContaining({ slug: second }),
    ]);
  });

  it('returns a purchase limit bounded by both stock and the cart quantity cap', async () => {
    for (const [slug, limit] of [
      [first, 1],
      [second, 0],
      [literal, 99],
    ] as const) {
      const details = await request(app)
        .get(`/api/v1/products/${slug}`)
        .expect(200);
      expect(details.body.data.purchaseLimit).toBe(limit);
    }
  });

  it('reads ratings and images and limits related results to visible products in the same category', async () => {
    const details = await request(app)
      .get('/api/v1/products/adult-cat-dry-food')
      .expect(200);
    expect(details.body.data).toMatchObject({
      categoryPath: [
        expect.objectContaining({ slug: 'cats' }),
        expect.objectContaining({ slug: 'cat-food' }),
      ],
      ratingAverage: expect.any(Number),
      ratingCount: expect.any(Number),
      ratingDistribution: [0, 0, 0, 0, 1],
      images: [
        expect.objectContaining({
          storageKey: 'seed/products/adult-cat-dry-food.webp',
        }),
      ],
    });

    const rated = await request(app)
      .get('/api/v1/products')
      .query({ category: 'cats', minRating: 3, sort: 'rating' })
      .expect(200);
    expect(rated.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slug: 'adult-cat-dry-food' }),
      ]),
    );
    const related = await request(app)
      .get(`/api/v1/products/${first}/related`)
      .expect(200);
    expect(
      related.body.data.map(({ slug }: { slug: string }) => slug).sort(),
    ).toEqual([second, literal].sort());

    for (const slug of [privateProduct, inactiveProduct, deletedProduct]) {
      const unavailable = await request(app)
        .get(`/api/v1/products/${slug}`)
        .expect(404);
      expect(unavailable.body.error.code).toBe('PRODUCT_NOT_FOUND');
      await request(app).get(`/api/v1/products/${slug}/related`).expect(404);
      await request(app).get(`/api/v1/products/${slug}/comments`).expect(404);
    }
  });

  it('publishes only approved comments with public fields and pagination', async () => {
    const approved = await request(app)
      .get('/api/v1/products/adult-cat-dry-food/comments')
      .expect(200);
    expect(approved.body.meta.totalItems).toBe(1);
    expect(approved.body.data).toEqual([
      {
        id: '80000000-0000-4000-8000-000000000001',
        content: expect.any(String),
        createdAt: expect.any(String),
        isVerifiedPurchase: true,
      },
    ]);

    const pending = await request(app)
      .get('/api/v1/products/dog-play-ball/comments')
      .expect(200);
    expect(pending.body.data).toEqual([]);
    const secondPage = await request(app)
      .get('/api/v1/products/adult-cat-dry-food/comments?page=2&pageSize=1')
      .expect(200);
    expect(secondPage.body.data).toEqual([]);
    expect(secondPage.body.meta).toEqual({
      page: 2,
      pageSize: 1,
      totalItems: 1,
      totalPages: 1,
    });
  });

  it.each([
    { sort: 'unknown' },
    { minPrice: 'abc' },
    { maxPrice: '9223372036854775808' },
    { minPrice: '100', maxPrice: '50' },
    { page: '0' },
    { pageSize: '101' },
    { q: 'x' },
    { q: 'a \u200c' },
    { minRating: '5.1' },
  ])('returns a validation envelope for %j', async (query) => {
    const response = await request(app)
      .get('/api/v1/products')
      .query(query)
      .expect(400);
    expect(response.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      requestId: expect.any(String),
    });
  });
});
