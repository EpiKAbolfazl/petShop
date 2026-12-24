import { raw, Router } from 'express';
import { validateRequest } from '../../../shared/middleware/validation.middleware.ts';
import { MAX_PRODUCT_IMAGE_BYTES } from '../../../shared/storage/product-media.ts';
import type { AdminProductImageService } from './admin-product-image.service.ts';
import { adminProductParams } from './admin-product.validation.ts';

import { AdminProductImageController } from './admin-product-image.controller.ts';
import {
  imageParams,
  orderBody,
  removeBody,
  validateUpload,
} from './admin-product-image.validation.ts';

export function createAdminProductImageRouter(
  service: AdminProductImageService,
) {
  const router = Router({ mergeParams: true });
  const controller = new AdminProductImageController(service);
  const id = validateRequest(adminProductParams, 'params');
  router.get('/', id, controller.get);
  router.post(
    '/',
    id,
    raw({
      type: 'multipart/form-data',
      limit: MAX_PRODUCT_IMAGE_BYTES + 16 * 1024,
      inflate: false,
    }),
    validateUpload,
    controller.upload,
  );
  router.put('/order', id, validateRequest(orderBody), controller.reorder);
  router.delete(
    '/:imageId',
    validateRequest(imageParams, 'params'),
    validateRequest(removeBody),
    controller.remove,
  );
  return router;
}

export function createProductMediaRouter(service: AdminProductImageService) {
  const router = Router();
  const controller = new AdminProductImageController(service);
  router.get('/:filename', controller.read);
  return router;
}
