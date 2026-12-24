import { Router } from 'express';
import { validateRequest } from '../../../shared/middleware/validation.middleware.ts';
import { AdminProductController } from './admin-product.controller.ts';
import type { AdminProductService } from './admin-product.service.ts';
import {
  adminProductDeleteBody,
  adminProductParams,
  adminProductsQuery,
  adminProductVisibilityBody,
  createAdminProductBody,
  updateAdminProductBody,
} from './admin-product.validation.ts';

// Mounted under the administrator authentication and role middleware.
export function createAdminProductRouter(service: AdminProductService) {
  const router = Router();
  const controller = new AdminProductController(service);
  const id = validateRequest(adminProductParams, 'params');

  router.get(
    '/',
    validateRequest(adminProductsQuery, 'query'),
    controller.list,
  );
  router.post('/', validateRequest(createAdminProductBody), controller.create);
  router.get('/:productId', id, controller.get);
  router.put(
    '/:productId',
    id,
    validateRequest(updateAdminProductBody),
    controller.update,
  );
  router.delete(
    '/:productId',
    id,
    validateRequest(adminProductDeleteBody),
    controller.softDelete,
  );
  router.patch(
    '/:productId/visibility',
    id,
    validateRequest(adminProductVisibilityBody),
    controller.setVisibility,
  );
  return router;
}
