import type {
  AdminComment,
  AdminOverview,
  CommentStatus,
  ModeratedCommentStatus,
} from '@petshop/contracts';
import {
  queryDatabase,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import { pageOffset, type PageResult } from '../../shared/http/pagination.ts';
import type { AdminCommentsQuery } from './admin.validation.ts';
import { insertAdminAudit } from './admin-audit.repository.ts';

const revision = 'extract(epoch from comment.updated_at)::text';

export class AdminRepository {
  private readonly client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.client = client;
  }

  async overview() {
    const { rows } = await queryDatabase<AdminOverview>(
      this.client,
      `SELECT
         (SELECT count(*)::float8 FROM products WHERE deleted_at IS NULL) AS "productCount",
         (SELECT count(*)::float8 FROM products
          WHERE is_active AND deleted_at IS NULL AND stock_quantity <= 5) AS "lowStockProductCount",
         (SELECT count(*)::float8 FROM orders WHERE status = 'pending_confirmation') AS "pendingOrderCount",
         (SELECT count(*)::float8 FROM comments
          WHERE status = 'pending' AND deleted_at IS NULL) AS "pendingCommentCount",
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
             'id', id, 'productTitle', product_title, 'status', metadata->>'to',
             'createdAt', created_at
           ) ORDER BY created_at DESC, id)
           FROM (
             SELECT log.id, log.metadata, log.created_at, product.title AS product_title
             FROM audit_logs log
             JOIN comments comment ON comment.id = log.resource_id
             JOIN products product ON product.id = comment.product_id
             WHERE log.resource_type = 'comment'
               AND action IN ('comment.approved', 'comment.rejected', 'comment.hidden')
             ORDER BY log.created_at DESC, log.id LIMIT 5
           ) recent
         ), '[]') AS "recentModeration"`,
    );
    return rows[0]!;
  }

  async listComments(query: AdminCommentsQuery) {
    const { rows } = await queryDatabase<PageResult<AdminComment>>(
      this.client,
      `WITH matches AS (
         SELECT comment.id, comment.content, comment.status,
           comment.is_verified_purchase AS "isVerifiedPurchase",
           comment.moderation_reason AS "moderationReason",
           comment.created_at AS "createdAt", comment.moderated_at AS "moderatedAt",
           author.username AS "authorUsername", ${revision} AS revision,
           jsonb_build_object('id', product.id, 'title', product.title) AS product
         FROM comments comment
         JOIN products product ON product.id = comment.product_id
         JOIN users author ON author.id = comment.user_id
         WHERE comment.deleted_at IS NULL
           AND ($1::comment_status IS NULL OR comment.status = $1)
           AND ($2::text IS NULL OR strpos(lower(product.title), lower($2)) > 0
             OR product.id::text = lower($2))
       ), page AS (
         SELECT * FROM matches ORDER BY "createdAt" DESC, id LIMIT $3 OFFSET $4
       )
       SELECT (SELECT count(*)::float8 FROM matches) AS "totalItems",
         COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "createdAt" DESC, id), '[]') AS items
       FROM page`,
      [
        query.status ?? null,
        query.product || null,
        query.pageSize,
        pageOffset(query),
      ],
    );
    return rows[0]!;
  }

  async lockComment(commentId: string) {
    const { rows } = await queryDatabase<
      Pick<AdminComment, 'status' | 'revision'>
    >(
      this.client,
      `SELECT comment.status, ${revision} AS revision
       FROM comments comment
       WHERE comment.id = $1 AND comment.deleted_at IS NULL
       FOR UPDATE`,
      [commentId],
    );
    return rows[0] ?? null;
  }

  async moderateComment(
    commentId: string,
    status: ModeratedCommentStatus,
    reason: string | null,
    actorUserId: string,
  ) {
    await queryDatabase(
      this.client,
      `UPDATE comments SET status = $2, moderation_reason = $3,
         moderated_at = now(), moderated_by_user_id = $4
       WHERE id = $1`,
      [commentId, status, reason, actorUserId],
    );
  }

  async auditModeration(input: {
    actorUserId: string;
    commentId: string;
    requestId: string;
    previousStatus: CommentStatus;
    status: ModeratedCommentStatus;
  }) {
    await insertAdminAudit(this.client, input, {
      action: `comment.${input.status}`,
      resourceType: 'comment',
      resourceId: input.commentId,
      metadata: { from: input.previousStatus, to: input.status },
    });
  }
}
