import { Router } from 'express';
import { paginationSchema } from '../../shared/http/pagination.ts';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { FeedbackController } from './feedback.controller.ts';
import type { FeedbackService } from './feedback.service.ts';
import {
  commentBody,
  commentParams,
  createCommentBody,
  feedbackProductParams,
  ratingBody,
} from './feedback.validation.ts';

const productId = validateRequest(feedbackProductParams, 'params');
const commentId = validateRequest(commentParams, 'params');
const pagination = validateRequest(paginationSchema, 'query');

// Mounted inside the authenticated customer router.
export function createFeedbackRouter(service: FeedbackService) {
  const router = Router();
  const controller = new FeedbackController(service);
  router.get(
    '/feedback/products/:productId',
    productId,
    controller.productState,
  );
  router.get('/comments', pagination, controller.listComments);
  router.post(
    '/comments',
    validateRequest(createCommentBody),
    controller.createComment,
  );
  router.put(
    '/comments/:commentId',
    commentId,
    validateRequest(commentBody),
    controller.updateComment,
  );
  router.delete('/comments/:commentId', commentId, controller.deleteComment);
  router.get('/ratings', pagination, controller.listRatings);
  router.put(
    '/ratings/:productId',
    productId,
    validateRequest(ratingBody),
    controller.saveRating,
  );
  return router;
}
