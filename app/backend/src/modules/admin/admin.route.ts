import { createAdminOperationsRouter } from './admin-operations.route.ts';
import type { AdminOperationsService } from './admin-operations.service.ts';
import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../shared/middleware/authentication.middleware.ts';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { commentParams } from '../feedback/feedback.validation.ts';
import { AdminController } from './admin.controller.ts';
import type { AdminService } from './admin.service.ts';
import {
  adminCommentsQuery,
  commentModerationBody,
} from './admin.validation.ts';
import { createAdminProductRouter } from './products/admin-product.route.ts';
import { createAdminProductImageRouter } from './products/admin-product-image.route.ts';
import type { AdminProductImageService } from './products/admin-product-image.service.ts';
import type { AdminProductService } from './products/admin-product.service.ts';

export function createAdminRouter(
  service: AdminService,
  products: AdminProductService,
  authenticate: RequestHandler,
  images: AdminProductImageService,
  operations: AdminOperationsService,
) {
  const router = Router();
  const controller = new AdminController(service);

  router.use(
    (_request, response, next) => {
      response.set('Cache-Control', 'no-store');
      next();
    },
    authenticate,
    requireRole('admin'),
  );
  router.use(createAdminOperationsRouter(operations));
  router.use(
    '/products/:productId/images',
    createAdminProductImageRouter(images),
  );
  router.use('/products', createAdminProductRouter(products));
  router.get('/overview', controller.overview);
  router.get(
    '/comments',
    validateRequest(adminCommentsQuery, 'query'),
    controller.listComments,
  );
  router.patch(
    '/comments/:commentId',
    validateRequest(commentParams, 'params'),
    validateRequest(commentModerationBody),
    controller.moderateComment,
  );
  return router;
}
