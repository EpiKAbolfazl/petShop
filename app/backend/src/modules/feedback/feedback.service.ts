import type { CreateCommentInput } from '@petshop/contracts';
import type { Pool } from 'pg';
import { withTransaction } from '../../shared/database/database.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import type { PageQuery } from '../../shared/http/pagination.ts';
import { FeedbackRepository } from './feedback.repository.ts';

export class FeedbackService {
  private readonly repository: FeedbackRepository;
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
    this.repository = new FeedbackRepository(pool);
  }

  private async productState(
    repository: FeedbackRepository,
    userId: string,
    productId: string,
  ) {
    const state = await repository.findProductState(userId, productId);
    if (!state)
      throw new ApplicationError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found.',
      );
    return state;
  }

  getProductState(userId: string, productId: string) {
    return this.productState(this.repository, userId, productId);
  }

  listComments(userId: string, query: PageQuery) {
    return this.repository.listComments(userId, query);
  }

  listRatings(userId: string, query: PageQuery) {
    return this.repository.listRatings(userId, query);
  }

  createComment(userId: string, { productId, content }: CreateCommentInput) {
    return withTransaction(this.pool, async (client) => {
      const repository = new FeedbackRepository(client);
      await repository.lockCommentAuthor(userId);
      const state = await this.productState(repository, userId, productId);
      if (state.activeCommentStatus) {
        throw new ApplicationError(
          409,
          'ACTIVE_COMMENT_EXISTS',
          'You already have a pending or approved comment for this product.',
        );
      }
      return repository.createComment(
        userId,
        productId,
        content,
        state.isVerifiedPurchase,
      );
    });
  }

  private async modifiableComment(
    repository: FeedbackRepository,
    userId: string,
    commentId: string,
  ) {
    const comment = await repository.findComment(userId, commentId);
    if (!comment)
      throw new ApplicationError(
        404,
        'COMMENT_NOT_FOUND',
        'Comment was not found.',
      );
    return comment;
  }

  updateComment(userId: string, commentId: string, content: string) {
    return withTransaction(this.pool, async (client) => {
      const repository = new FeedbackRepository(client);
      const comment = await this.modifiableComment(
        repository,
        userId,
        commentId,
      );
      if (comment.status !== 'pending' && comment.status !== 'approved') {
        throw new ApplicationError(
          409,
          'COMMENT_NOT_EDITABLE',
          'This comment cannot be edited.',
        );
      }
      if (comment.content === content) return comment;
      return repository.updateComment(userId, commentId, content);
    });
  }

  deleteComment(userId: string, commentId: string) {
    return withTransaction(this.pool, async (client) => {
      const repository = new FeedbackRepository(client);
      const comment = await this.modifiableComment(
        repository,
        userId,
        commentId,
      );
      if (comment.status !== 'pending') {
        throw new ApplicationError(
          409,
          'COMMENT_NOT_DELETABLE',
          'Only pending comments can be deleted.',
        );
      }
      await repository.deleteComment(userId, commentId);
      return { deleted: true as const };
    });
  }

  saveRating(userId: string, productId: string, score: number) {
    return withTransaction(this.pool, async (client) => {
      const repository = new FeedbackRepository(client);
      const state = await this.productState(repository, userId, productId);
      if (!state.isVerifiedPurchase) {
        throw new ApplicationError(
          403,
          'RATING_REQUIRES_DELIVERY',
          'Rating requires a delivered order containing this product.',
        );
      }
      return repository.saveRating(userId, productId, score);
    });
  }
}
