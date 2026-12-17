import { Router } from 'express';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { CatalogController } from './catalog.controller.ts';
import type { CatalogService } from './catalog.service.ts';
import {
  categoryParamsSchema,
  categoryProductsQuerySchema,
  categoryQuerySchema,
  productParamsSchema,
  productQuerySchema,
} from './catalog.validation.ts';

export function createCatalogRouter(service: CatalogService) {
  const router = Router();
  const controller = new CatalogController(service);

  router.get(
    '/categories',
    validateRequest(categoryQuerySchema, 'query'),
    controller.listCategories,
  );
  router.get(
    '/categories/:slug',
    validateRequest(categoryParamsSchema, 'params'),
    controller.getCategory,
  );
  router.get(
    '/categories/:slug/products',
    validateRequest(categoryParamsSchema, 'params'),
    validateRequest(categoryProductsQuerySchema, 'query'),
    controller.listCategoryProducts,
  );

  router.get(
    '/products',
    validateRequest(productQuerySchema, 'query'),
    controller.listProducts,
  );
  router.get(
    '/products/:slug',
    validateRequest(productParamsSchema, 'params'),
    controller.getProduct,
  );
  router.get(
    '/products/:slug/comments',
    validateRequest(productParamsSchema, 'params'),
    validateRequest(categoryQuerySchema, 'query'),
    controller.listProductComments,
  );
  router.get(
    '/products/:slug/related',
    validateRequest(productParamsSchema, 'params'),
    validateRequest(categoryQuerySchema, 'query'),
    controller.listRelatedProducts,
  );
  return router;
}
