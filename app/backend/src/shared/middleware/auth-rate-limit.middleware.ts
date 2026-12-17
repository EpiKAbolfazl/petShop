import type { RequestHandler } from 'express';
import { ApplicationError } from '../errors/application.error.ts';
import type { AuthRepository } from '../../modules/auth/auth.repository.ts';

export function createAuthRateLimit(options: {
  repository: AuthRepository;
  scope: string;
  maxRequests: number;
  windowSeconds: number;
  blockSeconds: number;
  hashKey: (scope: string, value: string) => string;
}): RequestHandler {
  return async (request, _response, next) => {
    try {
      const address = request.ip || request.socket.remoteAddress || 'unknown';
      const result = await options.repository.consumeRateLimit({
        scope: 'ip:' + options.scope,
        keyHash: options.hashKey('ip:' + options.scope, address),
        blockAt: options.maxRequests + 1,
        windowSeconds: options.windowSeconds,
        blockSeconds: options.blockSeconds,
      });
      if (!result.allowed)
        return next(
          new ApplicationError(
            429,
            'AUTH_RATE_LIMITED',
            'Too many requests. Please try again later.',
            { retryAfterSeconds: [String(result.retryAfterSeconds)] },
          ),
        );
      next();
    } catch (error) {
      next(error);
    }
  };
}
