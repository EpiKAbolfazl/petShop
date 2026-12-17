import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ApplicationError } from '../errors/application.error.ts';

export function validateRequest(
  schema: ZodType,
  target: 'body' | 'query' | 'params' = 'body',
): RequestHandler {
  return (request, response, next) => {
    const result = schema.safeParse(request[target]);
    if (!result.success) {
      const fields: Record<string, string[]> = {};
      for (const issue of result.error.issues) {
        const path = issue.path.map(String).join('.') || target;
        (fields[path] ??= []).push(issue.message);
      }
      return next(
        new ApplicationError(
          400,
          'VALIDATION_ERROR',
          'The request contains invalid fields.',
          fields,
        ),
      );
    }
    response.locals.validated = {
      ...response.locals.validated,
      [target]: result.data,
    };
    next();
  };
}
