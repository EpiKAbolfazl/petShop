import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../shared/middleware/authentication.middleware.ts';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { CartController } from './cart.controller.ts';
import type { CartService } from './cart.service.ts';
import {
  cartAddSchema,
  cartItemParams,
  cartQuantitySchema,
} from './cart.validation.ts';

export function createCartRouter(
  service: CartService,
  authenticate: RequestHandler,
) {
  const router = Router();
  const controller = new CartController(service);
  const itemParams = validateRequest(cartItemParams, 'params');

  router.use(
    (_request, response, next) => {
      response.set('Cache-Control', 'no-store');
      next();
    },
    authenticate,
    requireRole('customer'),
  );
  router.get('/', controller.get);
  router.post('/items', validateRequest(cartAddSchema), controller.add);
  router.put(
    '/items/:productId',
    itemParams,
    validateRequest(cartQuantitySchema),
    controller.update,
  );
  router.delete('/items/:productId', itemParams, controller.remove);
  router.delete('/', controller.clear);
  return router;
}
