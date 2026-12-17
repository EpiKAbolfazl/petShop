import type { RequestHandler } from 'express';
import { ApplicationError } from '../errors/application.error.ts';

/** All browser mutations require an allow-listed Origin, including cookie-based auth later. */
export function requireTrustedOrigin(
  origins: readonly string[],
): RequestHandler {
  return (request, _response, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
    const origin = request.get('origin');
    if (
      !origin ||
      !origins.includes(origin) ||
      request.get('sec-fetch-site') === 'cross-site'
    ) {
      return next(
        new ApplicationError(
          403,
          'ORIGIN_FORBIDDEN',
          'Request origin is not allowed.',
        ),
      );
    }
    next();
  };
}
