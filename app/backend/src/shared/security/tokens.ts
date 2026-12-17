import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { jwtVerify, SignJWT } from 'jose';
import type { UserRole } from '@petshop/contracts';

const ISSUER = 'petshop-api';
const AUDIENCE = 'petshop-web';

export interface AccessTokenPrincipal {
  userId: string;
  role: UserRole;
}

export interface TokenService {
  createAccessToken(principal: AccessTokenPrincipal): Promise<string>;
  verifyAccessToken(token: string): Promise<AccessTokenPrincipal>;
  createRefreshToken(): { id: string; token: string; hash: string };
  parseRefreshToken(token: string): { id: string; hash: string } | null;
}

export function createTokenService(options: {
  accessSecret: Uint8Array;
  refreshSecret: Uint8Array;
  accessTtlSeconds: number;
}): TokenService {
  const hashRefreshToken = (token: string) =>
    createHmac('sha256', options.refreshSecret)
      .update(token)
      .digest('base64url');

  return {
    async createAccessToken(principal) {
      return new SignJWT({ role: principal.role, type: 'access' })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(principal.userId)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt()
        .setExpirationTime(
          Math.floor(Date.now() / 1000) + options.accessTtlSeconds,
        )
        .sign(options.accessSecret);
    },
    async verifyAccessToken(token) {
      const { payload } = await jwtVerify(token, options.accessSecret, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      if (
        payload.type !== 'access' ||
        typeof payload.sub !== 'string' ||
        (payload.role !== 'customer' && payload.role !== 'admin')
      )
        throw new Error('Invalid access token claims.');
      return { userId: payload.sub, role: payload.role };
    },
    createRefreshToken() {
      const id = randomUUID();
      const token = id + '.' + randomBytes(32).toString('base64url');
      return { id, token, hash: hashRefreshToken(token) };
    },
    parseRefreshToken(token) {
      const separator = token.indexOf('.');
      if (separator <= 0 || separator === token.length - 1) return null;
      const id = token.slice(0, separator);
      if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)) return null;
      return { id, hash: hashRefreshToken(token) };
    },
  };
}
