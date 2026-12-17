import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { RequestHandler } from 'express';
import type { Logger } from '../logging/logger.ts';

export function requestContext(logger: Logger): RequestHandler {
  return (request, response, next) => {
    const startedAt = performance.now();
    // Generate IDs locally so untrusted headers cannot inject log correlation values.
    const requestId = randomUUID();
    response.locals.requestId = requestId;
    response.setHeader('X-Request-ID', requestId);
    let hasLogged = false;
    const handleFinish = () => {
      if (hasLogged) return;
      hasLogged = true;
      logger.info(
        {
          requestId,
          method: request.method,
          route: request.route?.path ?? 'unmatched',
          status: response.statusCode,
          durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
        },
        'Request completed',
      );
    };
    response.once('finish', handleFinish);
    response.once('close', handleFinish);
    next();
  };
}
