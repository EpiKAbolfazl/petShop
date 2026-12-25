import { paginationSchema } from '../../shared/http/pagination.ts';
import { Router } from 'express';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { AdminOperationsController } from './admin-operations.controller.ts';
import type { AdminOperationsService } from './admin-operations.service.ts';
import {
  resourceParams,
  categoryQuery,
  categoryBody,
  categoryUpdate,
  categoryVisibility,
  customerQuery,
  customerUpdate,
  orderQuery,
  orderUpdate,
  auditQuery,
} from './admin-operations.validation.ts';

export function createAdminOperationsRouter(service: AdminOperationsService) {
  const router = Router();
  const controller = new AdminOperationsController(service);
  const params = validateRequest(resourceParams, 'params');
  router.get(
    '/categories',
    validateRequest(categoryQuery, 'query'),
    controller.categories,
  );
  router.get(
    '/categories/:id/products',
    params,
    validateRequest(paginationSchema, 'query'),
    controller.categoryProducts,
  );
  router.post(
    '/categories',
    validateRequest(categoryBody),
    controller.createCategory,
  );
  router.put(
    '/categories/:id',
    params,
    validateRequest(categoryUpdate),
    controller.updateCategory,
  );
  router.patch(
    '/categories/:id/status',
    params,
    validateRequest(categoryVisibility),
    controller.categoryStatus,
  );
  router.get(
    '/users',
    validateRequest(customerQuery, 'query'),
    controller.customers,
  );
  router.patch(
    '/users/:id/status',
    params,
    validateRequest(customerUpdate),
    controller.customerStatus,
  );
  router.get(
    '/orders',
    validateRequest(orderQuery, 'query'),
    controller.orders,
  );
  router.get('/orders/:id', params, controller.order);
  router.patch(
    '/orders/:id/status',
    params,
    validateRequest(orderUpdate),
    controller.orderStatus,
  );
  router.get(
    '/audit-logs',
    validateRequest(auditQuery, 'query'),
    controller.auditLogs,
  );
  return router;
}
