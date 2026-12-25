import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import type { Environment } from './config/environment.ts';
import type { Logger } from './shared/logging/logger.ts';
import { requestContext } from './shared/middleware/request-context.middleware.ts';
import { requireTrustedOrigin } from './shared/middleware/security.middleware.ts';
import {
  errorHandler,
  notFound,
} from './shared/middleware/error.middleware.ts';
import { ApplicationError } from './shared/errors/application.error.ts';
import { CatalogRepository } from './modules/catalog/catalog.repository.ts';
import { createCatalogRouter } from './modules/catalog/catalog.route.ts';
import { CatalogService } from './modules/catalog/catalog.service.ts';
import { createHealthRouter } from './modules/health/health.route.ts';
import type { Pool } from 'pg';
import { AuthRepository } from './modules/auth/auth.repository.ts';
import { AuthService } from './modules/auth/auth.service.ts';
import { createAuthRouter } from './modules/auth/auth.route.ts';
import { resolveSecret } from './shared/security/secrets.ts';
import { createTokenService } from './shared/security/tokens.ts';
import { createAuthHasher, generateOtp } from './shared/security/auth-hash.ts';
import {
  FakeSmsProvider,
  type SmsProvider,
} from './shared/sms/sms-provider.ts';
import { KavenegarSmsProvider } from './shared/sms/kavenegar.provider.ts';
import { createAuthenticationMiddleware } from './shared/middleware/authentication.middleware.ts';
import { createCustomerRouter } from './modules/customer/customer.route.ts';
import { CustomerRepository } from './modules/customer/customer.repository.ts';
import { CustomerService } from './modules/customer/customer.service.ts';
import { FeedbackService } from './modules/feedback/feedback.service.ts';
import { CartRepository } from './modules/carts/cart.repository.ts';
import { createCartRouter } from './modules/carts/cart.route.ts';
import { CartService } from './modules/carts/cart.service.ts';
import { OrderRepository } from './modules/orders/order.repository.ts';
import { createOrderRouter } from './modules/orders/order.route.ts';
import { OrderService } from './modules/orders/order.service.ts';
import { createAdminRouter } from './modules/admin/admin.route.ts';
import { AdminOperationsService } from './modules/admin/admin-operations.service.ts';
import { AdminService } from './modules/admin/admin.service.ts';
import { AdminProductService } from './modules/admin/products/admin-product.service.ts';

import {
  LocalProductMedia,
  type ProductMediaStorage,
} from './shared/storage/product-media.ts';
import { AdminProductImageService } from './modules/admin/products/admin-product-image.service.ts';
import { createProductMediaRouter } from './modules/admin/products/admin-product-image.route.ts';

export interface AppDependencies {
  pool?: Pool;
  smsProvider?: SmsProvider;
  productMedia?: ProductMediaStorage;
}

export function createApp(
  config: Environment,
  logger: Logger,
  dependencies: AppDependencies = {},
) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use(requestContext(logger));
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.WEB_ORIGIN.includes(origin))
          return callback(null, true);
        callback(
          new ApplicationError(
            403,
            'ORIGIN_FORBIDDEN',
            'Request origin is not allowed.',
          ),
        );
      },
      credentials: true,
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
      exposedHeaders: ['X-Request-ID'],
    }),
  );
  app.use(requireTrustedOrigin(config.WEB_ORIGIN));
  app.use(express.json({ limit: config.BODY_LIMIT_BYTES }));
  app.use(cookieParser(config.COOKIE_SECRET));
  app.use('/api/v1', createHealthRouter());
  if (dependencies.pool) {
    const catalog = new CatalogRepository(dependencies.pool);
    app.use('/api/v1', createCatalogRouter(new CatalogService(catalog)));
    const repository = new AuthRepository(dependencies.pool);
    const otpSecret = resolveSecret(config, 'OTP_HASH_SECRET');
    const tokenService = createTokenService({
      accessSecret: resolveSecret(config, 'ACCESS_TOKEN_SECRET'),
      refreshSecret: resolveSecret(config, 'REFRESH_TOKEN_SECRET'),
      accessTtlSeconds: config.ACCESS_TOKEN_TTL,
    });
    const smsProvider =
      dependencies.smsProvider ??
      (config.SMS_PROVIDER === 'kavenegar'
        ? new KavenegarSmsProvider(
            config.KAVENEGAR_API_KEY!,
            config.KAVENEGAR_TEMPLATE!,
          )
        : new FakeSmsProvider());
    const authHasher = createAuthHasher(otpSecret);
    const service = new AuthService(
      config,
      repository,
      tokenService,
      smsProvider,
      otpSecret,
      config.SMS_PROVIDER === 'fake' && config.FAKE_SMS_CODE
        ? () => config.FAKE_SMS_CODE!
        : generateOtp,
    );
    app.use(
      '/api/v1/auth',
      createAuthRouter({
        config,
        logger,
        service,
        repository,
        hashRateLimitKey: authHasher.hashRateLimitKey,
      }),
    );
    const authenticate = createAuthenticationMiddleware(
      tokenService,
      repository,
    );
    const images = new AdminProductImageService(
      dependencies.pool,
      dependencies.productMedia ?? new LocalProductMedia(),
      logger,
    );
    app.use('/api/v1/media/products', createProductMediaRouter(images));
    app.use(
      '/api/v1/admin',
      createAdminRouter(
        new AdminService(dependencies.pool),
        new AdminProductService(dependencies.pool),
        authenticate,
        images,
        new AdminOperationsService(dependencies.pool),
      ),
    );
    app.use(
      '/api/v1/users/me',
      createCustomerRouter(
        new CustomerService(new CustomerRepository(dependencies.pool), catalog),
        authenticate,
        new FeedbackService(dependencies.pool),
      ),
    );
    const carts = new CartRepository(dependencies.pool);
    app.use(
      '/api/v1/cart',
      createCartRouter(new CartService(carts), authenticate),
    );
    app.use(
      '/api/v1/orders',
      createOrderRouter(
        new OrderService(new OrderRepository(dependencies.pool), carts),
        authenticate,
      ),
    );
  }
  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
