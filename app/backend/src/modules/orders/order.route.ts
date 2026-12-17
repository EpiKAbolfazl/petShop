import { Router, type RequestHandler } from 'express';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import { paginationSchema } from '../../shared/http/pagination.ts';
import { requireRole } from '../../shared/middleware/authentication.middleware.ts';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { OrderController } from './order.controller.ts';
import type { OrderService } from './order.service.ts';
import {
  checkoutKeySchema,
  checkoutSchema,
  orderParams,
} from './order.validation.ts';

const validateCheckoutKey: RequestHandler = (request, response, next) => {
  const key = checkoutKeySchema.safeParse(request.get('Idempotency-Key'));
  if (!key.success) {
    return next(
      new ApplicationError(
        400,
        'INVALID_IDEMPOTENCY_KEY',
        'A valid Idempotency-Key header is required.',
      ),
    );
  }
  response.locals.checkoutKey = key.data;
  next();
};

export function createOrderRouter(
  service: OrderService,
  authenticate: RequestHandler,
) {
  const router = Router();
  const controller = new OrderController(service);
  const params = validateRequest(orderParams, 'params');

  router.use(
    (_request, response, next) => {
      response.set('Cache-Control', 'no-store');
      next();
    },
    authenticate,
    requireRole('customer'),
  );
  router.get('/', validateRequest(paginationSchema, 'query'), controller.list);
  router.post(
    '/',
    validateCheckoutKey,
    validateRequest(checkoutSchema),
    controller.checkout,
  );
  router.get('/:orderId', params, controller.get);
  router.post('/:orderId/cancellation', params, controller.cancel);
  return router;
}
