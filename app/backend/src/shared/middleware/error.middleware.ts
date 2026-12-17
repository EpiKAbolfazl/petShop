import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ErrorResponse } from '@petshop/contracts';
import { ApplicationError } from '../errors/application.error.ts';
import type { Logger } from '../logging/logger.ts';

export const notFound: RequestHandler = (_request, _response, next) => {
  next(
    new ApplicationError(
      404,
      'NOT_FOUND',
      'The requested resource was not found.',
    ),
  );
};

function normalizeError(error: unknown): ApplicationError {
  if (error instanceof ApplicationError) return error;
  const type =
    typeof error === 'object' && error !== null && 'type' in error
      ? error.type
      : undefined;
  if (type === 'entity.too.large')
    return new ApplicationError(
      413,
      'PAYLOAD_TOO_LARGE',
      'Request body is too large.',
    );
  if (type === 'entity.parse.failed')
    return new ApplicationError(
      400,
      'INVALID_JSON',
      'Request body must contain valid JSON.',
    );
  if (type === 'charset.unsupported' || type === 'encoding.unsupported')
    return new ApplicationError(
      415,
      'UNSUPPORTED_ENCODING',
      'Request encoding is not supported.',
    );
  return new ApplicationError(
    500,
    'INTERNAL_ERROR',
    'An unexpected error occurred.',
  );
}

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _request, response, next) => {
    if (response.headersSent) return next(error);
    const mapped = normalizeError(error);
    const requestId = String(response.locals.requestId);
    const fields = { requestId, code: mapped.code, status: mapped.status };
    if (mapped.status >= 500) logger.error(fields, 'Request failed');
    else logger.warn(fields, 'Request rejected');
    const body: ErrorResponse = {
      success: false,
      error: {
        code: mapped.code,
        message: mapped.message,
        requestId,
        ...(mapped.fields ? { fields: mapped.fields } : {}),
      },
    };
    response.status(mapped.status).json(body);
  };
}
