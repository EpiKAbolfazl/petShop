import { Router, type RequestHandler } from 'express';
import { paginationSchema } from '../../shared/http/pagination.ts';
import { requireRole } from '../../shared/middleware/authentication.middleware.ts';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { createFeedbackRouter } from '../feedback/feedback.route.ts';
import type { FeedbackService } from '../feedback/feedback.service.ts';
import { CustomerController } from './customer.controller.ts';
import type { CustomerService } from './customer.service.ts';
import {
  addressParamsSchema,
  addressSchema,
  favoriteParamsSchema,
  profileUpdateSchema,
} from './customer.validation.ts';

export function createCustomerRouter(
  service: CustomerService,
  authenticate: RequestHandler,
  feedback: FeedbackService,
) {
  const router = Router();
  const controller = new CustomerController(service);
  const pagination = validateRequest(paginationSchema, 'query');
  const addressParams = validateRequest(addressParamsSchema, 'params');
  const favoriteParams = validateRequest(favoriteParamsSchema, 'params');

  router.use(
    (_request, response, next) => {
      response.set('Cache-Control', 'no-store');
      next();
    },
    authenticate,
    requireRole('customer'),
  );

  router.get('/', controller.getProfile);
  router.patch(
    '/',
    validateRequest(profileUpdateSchema),
    controller.updateProfile,
  );

  router.get('/addresses', pagination, controller.listAddresses);
  router.post(
    '/addresses',
    validateRequest(addressSchema),
    controller.createAddress,
  );
  router.get('/addresses/:addressId', addressParams, controller.getAddress);
  router.put(
    '/addresses/:addressId',
    addressParams,
    validateRequest(addressSchema),
    controller.updateAddress,
  );
  router.put(
    '/addresses/:addressId/default',
    addressParams,
    controller.makeDefaultAddress,
  );
  router.delete(
    '/addresses/:addressId',
    addressParams,
    controller.deleteAddress,
  );

  router.get('/favorites', pagination, controller.listFavorites);
  router.get('/favorites/:productId', favoriteParams, controller.getFavorite);
  router.put('/favorites/:productId', favoriteParams, controller.addFavorite);
  router.delete(
    '/favorites/:productId',
    favoriteParams,
    controller.removeFavorite,
  );
  router.use(createFeedbackRouter(feedback));
  return router;
}
