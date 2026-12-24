import type {
  CommentModerationInput,
  CommentStatus,
  ModeratedCommentStatus,
} from '@petshop/contracts';
import type { Pool } from 'pg';
import { withTransaction } from '../../shared/database/database.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import { AdminRepository } from './admin.repository.ts';
import type { AdminCommentsQuery } from './admin.validation.ts';

const transitions: Record<CommentStatus, readonly ModeratedCommentStatus[]> = {
  pending: ['approved', 'rejected'],
  approved: ['hidden'],
  rejected: [],
  hidden: [],
};

export class AdminService {
  private readonly pool: Pool;
  private readonly repository: AdminRepository;

  constructor(pool: Pool) {
    this.pool = pool;
    this.repository = new AdminRepository(pool);
  }

  overview() {
    return this.repository.overview();
  }

  listComments(query: AdminCommentsQuery) {
    return this.repository.listComments(query);
  }

  moderateComment(
    commentId: string,
    actorUserId: string,
    requestId: string,
    { status, reason, revision }: CommentModerationInput,
  ) {
    return withTransaction(this.pool, async (client) => {
      const repository = new AdminRepository(client);
      const comment = await repository.lockComment(commentId);
      if (!comment) {
        throw new ApplicationError(
          404,
          'COMMENT_NOT_FOUND',
          'Comment was not found.',
        );
      }
      if (comment.revision !== revision) {
        throw new ApplicationError(
          409,
          'COMMENT_CHANGED',
          'The comment changed after it was loaded.',
        );
      }
      if (!transitions[comment.status].includes(status)) {
        throw new ApplicationError(
          409,
          'INVALID_COMMENT_TRANSITION',
          'This moderation action is unavailable.',
        );
      }
      await repository.moderateComment(
        commentId,
        status,
        reason || null,
        actorUserId,
      );
      await repository.auditModeration({
        actorUserId,
        commentId,
        requestId,
        previousStatus: comment.status,
        status,
      });
      return { id: commentId, status };
    });
  }
}
