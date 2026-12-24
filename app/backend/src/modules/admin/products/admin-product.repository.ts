import type {
  AdminProduct,
  AdminProductInput,
  AdminProductSummary,
} from '@petshop/contracts';
import { DatabaseError as PostgresError } from 'pg';
import {
  queryDatabase,
  type DatabaseClient,
} from '../../../shared/database/database.ts';
import { mapDatabaseError } from '../../../shared/database/database.error.ts';
import {
  pageOffset,
  type PageResult,
} from '../../../shared/http/pagination.ts';
import { publicCategories } from '../../catalog/catalog.repository.ts';
import type { AdminProductsQuery } from './admin-product.validation.ts';

const status = `CASE WHEN product.deleted_at IS NOT NULL THEN 'deleted'
  WHEN product.is_active THEN 'active' ELSE 'inactive' END`;

const productFields = `
  product.id, product.title, product.slug, product.price_amount::text AS "priceToman",
  product.stock_quantity AS "stockQuantity", product.is_featured AS "isFeatured",
  ${status} AS status, extract(epoch from product.updated_at)::text AS revision,
  jsonb_build_object('id', category.id, 'name', category.name,
    'isAvailable', public_category.id IS NOT NULL) AS category
`;

const productSource = `
  FROM products product JOIN categories category ON category.id = product.category_id
  LEFT JOIN public_categories public_category ON public_category.id = category.id
`;

function productValues(input: AdminProductInput) {
  return [
    input.title,
    input.slug,
    input.categoryId,
    input.description,
    input.priceToman,
    input.stockQuantity,
    input.isFeatured,
  ];
}

export class AdminProductRepository {
  private readonly client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.client = client;
  }

  async list(query: AdminProductsQuery) {
    const { rows } = await queryDatabase<PageResult<AdminProductSummary>>(
      this.client,
      `${publicCategories}, matches AS (
        SELECT ${productFields}, product.created_at
        ${productSource}
        WHERE ($1::text IS NULL OR ${status} = $1)
          AND ($2::text IS NULL OR strpos(lower(product.title), lower($2)) > 0
            OR strpos(lower(product.slug), lower($2)) > 0)
      ), page AS (
        SELECT * FROM matches ORDER BY created_at DESC, id LIMIT $3 OFFSET $4
      )
      SELECT (SELECT count(*)::float8 FROM matches) AS "totalItems",
        COALESCE(jsonb_agg(to_jsonb(page) - 'created_at' ORDER BY created_at DESC, id), '[]') AS items
      FROM page`,
      [
        query.status ?? null,
        query.q || null,
        query.pageSize,
        pageOffset(query),
      ],
    );
    return rows[0]!;
  }

  async find(id: string, shouldLock = false) {
    const { rows } = await queryDatabase<AdminProduct>(
      this.client,
      `${publicCategories}
       SELECT ${productFields}, product.description
       ${productSource}
       WHERE product.id = $1
       ${shouldLock ? 'FOR UPDATE OF product' : ''}`,
      [id],
    );
    return rows[0] ?? null;
  }

  async isCategoryAvailable(id: string) {
    const { rows } = await queryDatabase<{ id: string }>(
      this.client,
      `${publicCategories} SELECT id FROM public_categories WHERE id = $1`,
      [id],
    );
    return rows.length > 0;
  }

  // The partial unique index arbitrates concurrent publication of the same slug.
  private async write(text: string, values: readonly unknown[]) {
    try {
      const { rows } = await this.client.query<{ id: string }>(text, values);
      return rows[0]!.id;
    } catch (error) {
      if (
        error instanceof PostgresError &&
        error.code === '23505' &&
        error.constraint === 'products_active_slug_key'
      )
        return null;
      throw mapDatabaseError(error);
    }
  }

  create(input: AdminProductInput) {
    return this.write(
      `INSERT INTO products (title, slug, category_id, description, price_amount, stock_quantity, is_featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      productValues(input),
    );
  }

  update(id: string, input: AdminProductInput) {
    return this.write(
      `UPDATE products SET title = $1, slug = $2, category_id = $3, description = $4,
         price_amount = $5, stock_quantity = $6, is_featured = $7
       WHERE id = $8 RETURNING id`,
      [...productValues(input), id],
    );
  }

  setVisibility(id: string, isActive: boolean) {
    return this.write(
      `UPDATE products SET is_active = $2, deleted_at = CASE WHEN $2 THEN NULL ELSE deleted_at END
       WHERE id = $1 RETURNING id`,
      [id, isActive],
    );
  }

  softDelete(id: string) {
    return this.write(
      `UPDATE products SET is_active = false, deleted_at = now()
       WHERE id = $1 RETURNING id`,
      [id],
    );
  }
}
