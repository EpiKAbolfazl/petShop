import type {
  CustomerComment,
  CustomerCommentEntry,
  CustomerRating,
  CustomerRatingEntry,
  ProductFeedbackState,
} from '@petshop/contracts';
import {
  queryDatabase,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import {
  pageOffset,
  type PageQuery,
  type PageResult,
} from '../../shared/http/pagination.ts';
import { publicCategories } from '../catalog/catalog.repository.ts';

const commentFields = `
  comment.id, comment.content, comment.status,
  comment.is_verified_purchase AS "isVerifiedPurchase",
  comment.moderation_reason AS "moderationReason", comment.created_at AS "createdAt"
`;
const ratingFields =
  'rating.id, rating.score, rating.updated_at AS "updatedAt"';
const verifiedPurchase = `EXISTS (
  SELECT 1
  FROM orders customer_order
  JOIN order_items item ON item.order_id = customer_order.id
  WHERE customer_order.customer_id = $1 AND item.product_id = product.id
    AND customer_order.status = 'delivered'
)`;
const productIsPublic =
  'category.id IS NOT NULL AND product.is_active AND product.deleted_at IS NULL';
const productFields = `
  jsonb_build_object(
    'id', product.id, 'title', product.title,
    'slug', CASE WHEN ${productIsPublic} THEN product.slug END
  ) AS product
`;

export class FeedbackRepository {
  private readonly client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.client = client;
  }

  async findProductState(userId: string, productId: string) {
    const { rows } = await queryDatabase<ProductFeedbackState>(
      this.client,
      `${publicCategories}
       SELECT ${verifiedPurchase} AS "isVerifiedPurchase",
         (
           SELECT comment.status FROM comments comment
           WHERE comment.product_id = product.id AND comment.user_id = $1
             AND comment.status IN ('pending', 'approved') AND comment.deleted_at IS NULL
           ORDER BY comment.created_at DESC, comment.id LIMIT 1
         ) AS "activeCommentStatus",
         (SELECT to_jsonb(saved) FROM (
           SELECT ${ratingFields} FROM ratings rating
           WHERE rating.product_id = product.id AND rating.user_id = $1
         ) saved) AS rating
       FROM products product JOIN public_categories category ON category.id = product.category_id
       WHERE product.id = $2 AND ${productIsPublic}`,
      [userId, productId],
    );
    return rows[0] ?? null;
  }

  async listComments(userId: string, query: PageQuery) {
    return this.list<CustomerCommentEntry>(
      userId,
      query,
      `SELECT ${commentFields}, ${productFields}
       FROM comments comment JOIN products product ON product.id = comment.product_id
       LEFT JOIN public_categories category ON category.id = product.category_id
       WHERE comment.user_id = $1 AND comment.deleted_at IS NULL`,
      '"createdAt" DESC, id',
    );
  }

  async listRatings(userId: string, query: PageQuery) {
    return this.list<CustomerRatingEntry>(
      userId,
      query,
      `SELECT ${ratingFields}, ${productFields},
         (${productIsPublic} AND ${verifiedPurchase}) AS "canRate"
       FROM ratings rating JOIN products product ON product.id = rating.product_id
       LEFT JOIN public_categories category ON category.id = product.category_id
       WHERE rating.user_id = $1`,
      '"updatedAt" DESC, id',
    );
  }

  private async list<Entry>(
    userId: string,
    query: PageQuery,
    source: string,
    order: string,
  ) {
    const { rows } = await queryDatabase<PageResult<Entry>>(
      this.client,
      `${publicCategories}, feedback AS (${source}), page AS (
         SELECT * FROM feedback ORDER BY ${order} LIMIT $2 OFFSET $3
       )
       SELECT (SELECT count(*)::float8 FROM feedback) AS "totalItems",
         COALESCE(jsonb_agg(to_jsonb(page) ORDER BY ${order}), '[]') AS items
       FROM page`,
      [userId, query.pageSize, pageOffset(query)],
    );
    return rows[0]!;
  }

  // Serializes the active-comment check and insert without changing existing comments.
  async lockCommentAuthor(userId: string) {
    await queryDatabase(
      this.client,
      'SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE',
      [userId],
    );
  }

  async createComment(
    userId: string,
    productId: string,
    content: string,
    isVerifiedPurchase: boolean,
  ) {
    const { rows } = await queryDatabase<CustomerComment>(
      this.client,
      `INSERT INTO comments AS comment (user_id, product_id, content, is_verified_purchase)
       VALUES ($1, $2, $3, $4)
       RETURNING ${commentFields}`,
      [userId, productId, content, isVerifiedPurchase],
    );
    return rows[0]!;
  }

  async findComment(userId: string, commentId: string) {
    const { rows } = await queryDatabase<CustomerComment>(
      this.client,
      `SELECT ${commentFields} FROM comments comment
       WHERE comment.user_id = $1 AND comment.id = $2 AND comment.deleted_at IS NULL
       FOR UPDATE`,
      [userId, commentId],
    );
    return rows[0] ?? null;
  }

  async updateComment(userId: string, commentId: string, content: string) {
    const { rows } = await queryDatabase<CustomerComment>(
      this.client,
      `UPDATE comments comment
       SET content = $3, status = 'pending', moderated_at = NULL,
           moderated_by_user_id = NULL, moderation_reason = NULL
       WHERE comment.user_id = $1 AND comment.id = $2
       RETURNING ${commentFields}`,
      [userId, commentId, content],
    );
    return rows[0]!;
  }

  async deleteComment(userId: string, commentId: string) {
    await queryDatabase(
      this.client,
      'UPDATE comments SET deleted_at = now() WHERE user_id = $1 AND id = $2',
      [userId, commentId],
    );
  }

  async saveRating(userId: string, productId: string, score: number) {
    const { rows } = await queryDatabase<CustomerRating>(
      this.client,
      `INSERT INTO ratings AS rating (user_id, product_id, score, is_verified_purchase)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET score = EXCLUDED.score, is_verified_purchase = true
       RETURNING ${ratingFields}`,
      [userId, productId, score],
    );
    return rows[0]!;
  }
}
