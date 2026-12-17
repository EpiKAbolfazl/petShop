import type {
  CatalogCategory,
  CatalogCategoryDetails,
  CatalogProduct,
  CatalogProductComment,
  CatalogProductDetails,
  CatalogSort,
  CustomerFavorite,
} from '@petshop/contracts';
import { MAX_CART_ITEM_QUANTITY } from '../../shared/commerce.ts';
import {
  queryDatabase,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import {
  pageOffset,
  type PageQuery,
  type PageResult as CatalogPage,
} from '../../shared/http/pagination.ts';
import type { CategoryQuery, ProductQuery } from './catalog.validation.ts';

// Start from public roots so a hidden ancestor hides its entire subtree.
export const publicCategories = `WITH RECURSIVE public_categories AS (
  SELECT id, slug, name, description, parent_id, sort_order,
         ARRAY[lower(slug)::text] AS ancestor_slugs,
         jsonb_build_array(jsonb_build_object('id', id, 'slug', slug, 'name', name)) AS category_path
  FROM categories
  WHERE parent_id IS NULL AND is_active AND deleted_at IS NULL
  UNION ALL
  SELECT child.id, child.slug, child.name, child.description, child.parent_id, child.sort_order,
         parent.ancestor_slugs || lower(child.slug)::text,
         parent.category_path || jsonb_build_array(
           jsonb_build_object('id', child.id, 'slug', child.slug, 'name', child.name)
         )
  FROM categories child
  JOIN public_categories parent ON parent.id = child.parent_id
  WHERE child.is_active AND child.deleted_at IS NULL
)`;

const ratingDistribution = `
  jsonb_build_array(
    count(*) FILTER (WHERE score = 1),
    count(*) FILTER (WHERE score = 2),
    count(*) FILTER (WHERE score = 3),
    count(*) FILTER (WHERE score = 4),
    count(*) FILTER (WHERE score = 5)
  ) AS rating_distribution
`;

function productSource({ includeDistribution = false } = {}) {
  return `
    FROM products product
    JOIN public_categories category ON category.id = product.category_id
    LEFT JOIN LATERAL (
      SELECT avg(score)::float8 AS rating_average, count(*)::float8 AS rating_count
        ${includeDistribution ? `, ${ratingDistribution}` : ''}
      FROM ratings WHERE product_id = product.id
    ) rating ON true
  `;
}

const productFields = `
  product.id, product.slug, product.title, product.price_amount::text AS "priceToman",
  product.stock_quantity > 0 AS "isInStock",
  rating.rating_average AS "ratingAverage", rating.rating_count AS "ratingCount",
  jsonb_build_object('id', category.id, 'slug', category.slug, 'name', category.name) AS category
`;

const imageFields = `jsonb_build_object('storageKey', image.storage_key, 'altText', image.alt_text)`;
const primaryImage = `(
  SELECT ${imageFields} FROM product_images image
  WHERE image.product_id = product.id
  ORDER BY image.is_primary DESC, image.sort_order
  LIMIT 1
)`;

const productOrder: Record<CatalogSort, string> = {
  newest: 'created_at DESC, id',
  'price-asc': 'price_amount ASC, created_at DESC, id',
  'price-desc': 'price_amount DESC, created_at DESC, id',
  rating:
    '"ratingAverage" DESC NULLS LAST, "ratingCount" DESC, created_at DESC, id',
};

export class CatalogRepository {
  private readonly client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.client = client;
  }

  async listCategories(query: CategoryQuery) {
    const { rows } = await queryDatabase<CatalogPage<CatalogCategory>>(
      this.client,
      `${publicCategories}, page AS (
         SELECT id, slug, name, description, parent_id AS "parentId", sort_order
         FROM public_categories ORDER BY sort_order, name, id LIMIT $1 OFFSET $2
       )
       SELECT (SELECT count(*)::float8 FROM public_categories) AS "totalItems",
         COALESCE(jsonb_agg(to_jsonb(page) - 'sort_order' ORDER BY sort_order, name, id), '[]') AS items
       FROM page`,
      [query.pageSize, pageOffset(query)],
    );
    return rows[0]!;
  }

  async findCategory(slug: string) {
    const { rows } = await queryDatabase<CatalogCategoryDetails>(
      this.client,
      `${publicCategories}
       SELECT category.id, category.slug, category.name, category.description,
         category.parent_id AS "parentId", category.category_path AS "categoryPath",
         COALESCE((
           SELECT jsonb_agg(
             jsonb_build_object('id', child.id, 'slug', child.slug, 'name', child.name)
             ORDER BY child.sort_order, child.name, child.id
           )
           FROM public_categories child WHERE child.parent_id = category.id
         ), '[]') AS children
       FROM public_categories category WHERE lower(category.slug) = lower($1)`,
      [slug],
    );
    return rows[0] ?? null;
  }

  async listProducts(
    query: ProductQuery,
    relatedTo?: { productId: string; categoryId: string },
  ) {
    const order = productOrder[query.sort];
    const { rows } = await queryDatabase<CatalogPage<CatalogProduct>>(
      this.client,
      `${publicCategories}, matched AS (
         SELECT ${productFields}, product.created_at, product.price_amount
         ${productSource()}
         WHERE product.is_active AND product.deleted_at IS NULL
           AND ($1::text IS NULL OR lower($1) = ANY(category.ancestor_slugs))
           AND ($2::boolean IS NULL OR (product.stock_quantity > 0) = $2)
           AND ($3::bigint IS NULL OR product.price_amount >= $3)
           AND ($4::bigint IS NULL OR product.price_amount <= $4)
           AND ($5::float8 IS NULL OR rating.rating_average >= $5)
           AND ($6::boolean IS NULL OR product.is_featured = $6)
           AND ($7::text IS NULL OR EXISTS (
             SELECT 1
             FROM unnest(ARRAY[product.title, product.description, product.slug, category.name]) AS fields(value)
             WHERE regexp_replace(
               translate(lower(value), U&'\\064A\\0643', U&'\\06CC\\06A9'),
               U&'[[:space:]\\200C]+', '', 'g'
             ) LIKE $7 ESCAPE '!'
           ))
           AND ($8::uuid IS NULL OR product.category_id = $8)
           AND ($9::uuid IS NULL OR product.id <> $9)
       ), page AS (
         SELECT product.*, ${primaryImage} AS image FROM matched product
         ORDER BY ${order} LIMIT $10 OFFSET $11
       )
       SELECT (SELECT count(*)::float8 FROM matched) AS "totalItems",
         COALESCE(jsonb_agg(to_jsonb(page) - ARRAY['created_at', 'price_amount'] ORDER BY ${order}), '[]') AS items
       FROM page`,
      [
        query.category ?? null,
        query.availability === undefined
          ? null
          : query.availability === 'in-stock',
        query.minPrice ?? null,
        query.maxPrice ?? null,
        query.minRating ?? null,
        query.featured ?? null,
        query.q ? `%${query.q.replace(/[!%_]/g, '!$&')}%` : null,
        relatedTo?.categoryId ?? null,
        relatedTo?.productId ?? null,
        query.pageSize,
        pageOffset(query),
      ],
    );
    return rows[0]!;
  }

  async findProduct(slug: string) {
    const { rows } = await queryDatabase<CatalogProductDetails>(
      this.client,
      `${publicCategories}
       SELECT ${productFields}, product.description, category.category_path AS "categoryPath",
         rating.rating_distribution AS "ratingDistribution",
         LEAST(product.stock_quantity, $2::integer) AS "purchaseLimit",
         ${primaryImage} AS image,
         COALESCE((
           SELECT jsonb_agg(${imageFields} ORDER BY image.is_primary DESC, image.sort_order)
           FROM product_images image WHERE image.product_id = product.id
         ), '[]') AS images
       ${productSource({ includeDistribution: true })}
       WHERE product.is_active AND product.deleted_at IS NULL AND lower(product.slug) = lower($1)`,
      [slug, MAX_CART_ITEM_QUANTITY],
    );
    return rows[0] ?? null;
  }

  async listProductComments(slug: string, query: CategoryQuery) {
    const { rows } = await queryDatabase<CatalogPage<CatalogProductComment>>(
      this.client,
      `${publicCategories}, public_product AS (
         SELECT product.id
         FROM products product
         JOIN public_categories category ON category.id = product.category_id
         WHERE product.is_active AND product.deleted_at IS NULL AND lower(product.slug) = lower($1)
       ), approved AS (
         SELECT comment.id, comment.content, comment.created_at AS "createdAt",
                comment.is_verified_purchase AS "isVerifiedPurchase"
         FROM comments comment JOIN public_product product ON product.id = comment.product_id
         WHERE comment.status = 'approved' AND comment.deleted_at IS NULL
       ), page AS (
         SELECT * FROM approved ORDER BY "createdAt" DESC, id LIMIT $2 OFFSET $3
       )
       SELECT (SELECT count(*)::float8 FROM approved) AS "totalItems",
         COALESCE((SELECT jsonb_agg(page ORDER BY "createdAt" DESC, id) FROM page), '[]') AS items
       FROM public_product`,
      [slug, query.pageSize, pageOffset(query)],
    );
    return rows[0] ?? null;
  }

  async listFavoriteProducts(userId: string, query: PageQuery) {
    const { rows } = await queryDatabase<CatalogPage<CustomerFavorite>>(
      this.client,
      `${publicCategories}, page AS (
         SELECT product_id, created_at FROM favorites WHERE user_id = $1
         ORDER BY created_at DESC, product_id LIMIT $2 OFFSET $3
       )
       SELECT (SELECT count(*)::float8 FROM favorites WHERE user_id = $1) AS "totalItems",
              COALESCE(jsonb_agg(
                jsonb_build_object('productId', page.product_id, 'product', to_jsonb(summary))
                ORDER BY page.created_at DESC, page.product_id
              ), '[]') AS items
       FROM page
       LEFT JOIN LATERAL (
         SELECT ${productFields}, ${primaryImage} AS image
         ${productSource()}
         WHERE product.id = page.product_id AND product.is_active AND product.deleted_at IS NULL
       ) summary ON true`,
      [userId, query.pageSize, pageOffset(query)],
    );
    return rows[0]!;
  }
}
