import { Router, type CookieOptions } from 'express';
import type { Environment } from '../../config/environment.ts';
import type { Logger } from '../../shared/logging/logger.ts';
import { validateRequest } from '../../shared/middleware/validation.middleware.ts';
import { createAuthRateLimit } from '../../shared/middleware/auth-rate-limit.middleware.ts';
import type { AuthRepository } from './auth.repository.ts';
import type { AuthService } from './auth.service.ts';
import { AuthController } from './auth.controller.ts';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendOtpSchema,
  resetPasswordSchema,
  verifyMobileSchema,
} from './auth.validation.ts';

export function createAuthRouter(options: {
  config: Environment;
  logger: Logger;
  service: AuthService;
  repository: AuthRepository;
  hashRateLimitKey: (scope: string, value: string) => string;
}) {
  const router = Router();
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: options.config.NODE_ENV === 'production',
    sameSite: 'strict',
    signed: true,
    path: '/api/v1/auth',
    maxAge: options.config.REFRESH_TOKEN_TTL * 1000,
  };
  const controller = new AuthController(
    options.service,
    cookieOptions,
    options.logger,
  );
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  const rateLimit = (scope: string, maxRequests: number) =>
    createAuthRateLimit({
      repository: options.repository,
      scope,
      maxRequests,
      windowSeconds: 15 * 60,
      blockSeconds: 15 * 60,
      hashKey: options.hashRateLimitKey,
    });

  router.post(
    '/register',
    rateLimit('register', 10),
    validateRequest(registerSchema),
    controller.register,
  );
  router.post(
    '/verify-mobile',
    rateLimit('verify-mobile', 30),
    validateRequest(verifyMobileSchema),
    controller.verifyMobile,
  );
  router.post(
    '/resend-otp',
    rateLimit('resend-otp', 10),
    validateRequest(resendOtpSchema),
    controller.resendOtp,
  );
  router.post(
    '/login',
    rateLimit('login', 30),
    validateRequest(loginSchema),
    controller.login,
  );
  router.post('/refresh', rateLimit('refresh', 60), controller.refresh);
  router.post('/logout', rateLimit('logout', 60), controller.logout);
  router.post(
    '/forgot-password',
    rateLimit('forgot-password', 10),
    validateRequest(forgotPasswordSchema),
    controller.forgotPassword,
  );
  router.post(
    '/reset-password',
    rateLimit('reset-password', 20),
    validateRequest(resetPasswordSchema),
    controller.resetPassword,
  );
  return router;
}
