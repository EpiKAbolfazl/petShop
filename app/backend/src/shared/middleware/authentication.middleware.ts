import type { Request, RequestHandler } from 'express';
import type { UserRole } from '@petshop/contracts';
import type { AuthRepository } from '../../modules/auth/auth.repository.ts';
import { ApplicationError } from '../errors/application.error.ts';
import type { TokenService } from '../security/tokens.ts';

const UNAUTHENTICATED = new ApplicationError(
  401,
  'AUTHENTICATION_REQUIRED',
  'Authentication is required.',
);

export function createAuthenticationMiddleware(
  tokenService: TokenService,
  repository: AuthRepository,
): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.get('authorization');
    const match = /^Bearer ([^\s]+)$/.exec(authorization ?? '');
    if (!match?.[1]) return next(UNAUTHENTICATED);
    try {
      const principal = await tokenService.verifyAccessToken(match[1]);
      const user = await repository.findUserById(principal.userId);
      if (
        !user ||
        user.status !== 'active' ||
        !user.mobileVerifiedAt ||
        user.role !== principal.role
      )
        return next(UNAUTHENTICATED);
      request.authenticatedUser = { id: user.id, role: user.role };
      next();
    } catch {
      next(UNAUTHENTICATED);
    }
  };
}

export function requireRole(...roles: readonly UserRole[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.authenticatedUser) return next(UNAUTHENTICATED);
    if (!roles.includes(request.authenticatedUser.role))
      return next(
        new ApplicationError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.',
        ),
      );
    next();
  };
}

export function requireOwnership(
  resolveOwnerId: (request: Request) => string | Promise<string>,
): RequestHandler {
  return async (request, _response, next) => {
    if (!request.authenticatedUser) return next(UNAUTHENTICATED);
    try {
      const ownerId = await resolveOwnerId(request);
      if (ownerId !== request.authenticatedUser.id)
        return next(
          new ApplicationError(
            403,
            'FORBIDDEN',
            'You do not have permission to access this resource.',
          ),
        );
      next();
    } catch (error) {
      next(error);
    }
  };
}
