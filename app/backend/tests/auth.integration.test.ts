import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnvironment } from '../src/config/environment.ts';
import { AuthRepository } from '../src/modules/auth/auth.repository.ts';
import { createDatabasePool } from '../src/shared/database/database.ts';
import { runMigrations } from '../src/shared/database/migrate.ts';
import { errorHandler } from '../src/shared/middleware/error.middleware.ts';
import { ApplicationError } from '../src/shared/errors/application.error.ts';
import {
  createAuthenticationMiddleware,
  requireOwnership,
  requireRole,
} from '../src/shared/middleware/authentication.middleware.ts';
import { requestContext } from '../src/shared/middleware/request-context.middleware.ts';
import { sendSuccess } from '../src/shared/http/response.ts';
import { createLogger } from '../src/shared/logging/logger.ts';
import { resolveSecret } from '../src/shared/security/secrets.ts';
import { createTokenService } from '../src/shared/security/tokens.ts';
import { FakeSmsProvider } from '../src/shared/sms/sms-provider.ts';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const origin = 'http://localhost:3000';
const migrationsDirectory = fileURLToPath(
  new URL('../migrations/', import.meta.url),
);

function isIsolatedTestDatabase(value: string): boolean {
  try {
    return decodeURIComponent(new URL(value).pathname.slice(1)).endsWith(
      '_test',
    );
  } catch {
    return false;
  }
}

if (testDatabaseUrl && !isIsolatedTestDatabase(testDatabaseUrl))
  throw new Error('TEST_DATABASE_URL must target a database ending in _test.');

describe.skipIf(!testDatabaseUrl)('authentication API', () => {
  const logger = createLogger('silent');
  const config = parseEnvironment({
    NODE_ENV: 'test',
    WEB_ORIGIN: origin,
    COOKIE_SECRET: 'auth-test-cookie-secret-at-least-32-characters',
    DATABASE_URL:
      testDatabaseUrl ?? 'postgresql://localhost:5432/pet_shop_test',
    LOG_LEVEL: 'silent',
    OTP_RESEND_COOLDOWN_SECONDS: '30',
    OTP_DAILY_SEND_LIMIT: '5',
    SMS_PROVIDER: 'fake',
  });
  const smsProvider = new FakeSmsProvider();
  let pool: Pool;
  let app: ReturnType<typeof createApp>;
  let sequence = 0;

  beforeAll(async () => {
    pool = createDatabasePool(config, logger);
    await runMigrations(pool, migrationsDirectory);
    await cleanup();
    app = createApp(config, logger, { pool, smsProvider });
  });

  afterAll(async () => {
    await cleanup();
    await pool?.end();
  });

  async function cleanup() {
    if (!pool) return;
    await pool.query(`DELETE FROM audit_logs WHERE action LIKE 'auth.%'`);
    await pool.query(`DELETE FROM users WHERE mobile LIKE '0988%'`);
    await pool.query(
      `DELETE FROM auth_rate_limits
       WHERE scope = 'login-identifier' OR scope LIKE 'ip:%'`,
    );
  }

  function nextIdentity() {
    sequence += 1;
    const suffix = String(sequence).padStart(7, '0');
    return {
      mobile: '0988' + suffix,
      username: 'auth_user_' + suffix,
      email: 'auth_' + suffix + '@example.test',
      password: 'ValidPassword2026!',
    };
  }

  function latestCode(mobile: string, purpose: string): string {
    const message = [...smsProvider.messages]
      .reverse()
      .find(
        (candidate) =>
          candidate.mobile === mobile && candidate.purpose === purpose,
      );
    if (!message) throw new Error('Expected fake SMS message.');
    return message.code;
  }

  async function registerVerified() {
    const identity = nextIdentity();
    const registration = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({
        ...identity,
        passwordConfirmation: identity.password,
      });
    expect(registration.status).toBe(201);
    const userId = registration.body.data.user.id as string;
    const verification = await request(app)
      .post('/api/v1/auth/verify-mobile')
      .set('Origin', origin)
      .send({
        mobile: identity.mobile,
        code: latestCode(identity.mobile, 'mobile_verification'),
      });
    expect(verification.status).toBe(200);
    return { ...identity, userId };
  }

  function refreshCookie(response: request.Response): string {
    const header = response.headers['set-cookie'];
    const value = Array.isArray(header) ? header[0] : header;
    if (!value) throw new Error('Expected refresh cookie.');
    return value.split(';')[0]!;
  }

  it('registers with Argon2id, rejects duplicates, and verifies mobile OTP', async () => {
    const identity = nextIdentity();
    const registration = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ ...identity, passwordConfirmation: identity.password });
    expect(registration.status).toBe(201);
    expect(registration.body.data).toMatchObject({
      verificationRequired: true,
      user: { mobile: identity.mobile, isMobileVerified: false },
      otp: {
        expiresIn: config.OTP_TTL_SECONDS,
        resendAfter: config.OTP_RESEND_COOLDOWN_SECONDS,
      },
    });
    const stored = await pool.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE mobile = $1',
      [identity.mobile],
    );
    expect(stored.rows[0]?.password_hash).toMatch(/^\$argon2id\$/);
    expect(stored.rows[0]?.password_hash).not.toContain(identity.password);

    const duplicate = await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ ...identity, passwordConfirmation: identity.password });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('IDENTIFIER_CONFLICT');

    const wrong = await request(app)
      .post('/api/v1/auth/verify-mobile')
      .set('Origin', origin)
      .send({ mobile: identity.mobile, code: '000000' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('INVALID_OTP');

    const verified = await request(app)
      .post('/api/v1/auth/verify-mobile')
      .set('Origin', origin)
      .send({
        mobile: identity.mobile,
        code: latestCode(identity.mobile, 'mobile_verification'),
      });
    expect(verified.body.data).toEqual({ verified: true });
  });

  it('enforces OTP cooldown, OTP attempt limits, and five-attempt login throttling', async () => {
    const unverified = nextIdentity();
    await request(app)
      .post('/api/v1/auth/register')
      .set('Origin', origin)
      .send({ ...unverified, passwordConfirmation: unverified.password });
    const resend = await request(app)
      .post('/api/v1/auth/resend-otp')
      .set('Origin', origin)
      .send({ mobile: unverified.mobile });
    expect(resend.status).toBe(429);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await request(app)
        .post('/api/v1/auth/verify-mobile')
        .set('Origin', origin)
        .send({ mobile: unverified.mobile, code: '000000' });
      expect(response.status).toBe(400);
    }
    const exhausted = await request(app)
      .post('/api/v1/auth/verify-mobile')
      .set('Origin', origin)
      .send({
        mobile: unverified.mobile,
        code: latestCode(unverified.mobile, 'mobile_verification'),
      });
    expect(exhausted.status).toBe(400);

    const identity = await registerVerified();

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .set('Origin', origin)
        .send({ identifier: identity.mobile, password: 'WrongPassword2026!' });
      expect(response.status).toBe(401);
    }
    const throttled = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: identity.mobile, password: 'WrongPassword2026!' });
    expect(throttled.status).toBe(429);
    expect(throttled.body.error.code).toBe('AUTH_THROTTLED');
  });

  it('rotates refresh tokens and revokes the family after reuse', async () => {
    const identity = await registerVerified();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: identity.email, password: identity.password });
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toEqual(expect.any(String));
    const firstCookie = refreshCookie(login);
    expect(login.headers['set-cookie']?.[0] ?? '').toContain('HttpOnly');
    expect(login.headers['set-cookie']?.[0] ?? '').toContain('SameSite=Strict');

    const rotated = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', firstCookie);
    expect(rotated.status).toBe(200);
    const secondCookie = refreshCookie(rotated);
    expect(secondCookie).not.toBe(firstCookie);

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', firstCookie);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('INVALID_SESSION');

    const revokedFamily = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', secondCookie);
    expect(revokedFamily.status).toBe(401);
  });

  it('logs out by revoking the current refresh token and clearing its cookie', async () => {
    const identity = await registerVerified();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: identity.mobile, password: identity.password });
    const cookie = refreshCookie(login);
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', origin)
      .set('Cookie', cookie);
    expect(logout.status).toBe(200);
    expect(logout.body.data).toEqual({ loggedOut: true });
    expect(logout.headers['set-cookie']?.[0] ?? '').toContain(
      'petshop_refresh=',
    );
    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', cookie);
    expect(refresh.status).toBe(401);
  });

  it('uses neutral recovery responses, resets password, and revokes old sessions', async () => {
    const identity = await registerVerified();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: identity.username, password: identity.password });
    const oldCookie = refreshCookie(login);
    const messageCount = smsProvider.messages.length;

    const unknown = await request(app)
      .post('/api/v1/auth/forgot-password')
      .set('Origin', origin)
      .send({ mobile: '09999999999' });
    expect(unknown.status).toBe(202);
    expect(unknown.body.data).toEqual({
      accepted: true,
      otp: {
        expiresIn: config.OTP_TTL_SECONDS,
        resendAfter: config.OTP_RESEND_COOLDOWN_SECONDS,
      },
    });
    expect(smsProvider.messages).toHaveLength(messageCount);

    const recovery = await request(app)
      .post('/api/v1/auth/forgot-password')
      .set('Origin', origin)
      .send({ mobile: identity.mobile });
    expect(recovery.status).toBe(202);
    expect(recovery.body.data).toEqual(unknown.body.data);
    const newPassword = 'NewSecurePassword2027!';
    const reset = await request(app)
      .post('/api/v1/auth/reset-password')
      .set('Origin', origin)
      .send({
        mobile: identity.mobile,
        code: latestCode(identity.mobile, 'password_recovery'),
        password: newPassword,
        passwordConfirmation: newPassword,
      });
    expect(reset.body.data).toEqual({ reset: true });

    const oldLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: identity.mobile, password: identity.password });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: identity.mobile, password: newPassword });
    expect(newLogin.status).toBe(200);
    const revoked = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', origin)
      .set('Cookie', oldCookie);
    expect(revoked.status).toBe(401);
  });

  it('keeps recovery acceptance neutral when SMS delivery fails', async () => {
    const identity = await registerVerified();
    const sending = vi
      .spyOn(smsProvider, 'sendOtp')
      .mockRejectedValueOnce(
        new ApplicationError(
          503,
          'SMS_PROVIDER_UNAVAILABLE',
          'SMS delivery unavailable.',
        ),
      );
    try {
      const known = await request(app)
        .post('/api/v1/auth/forgot-password')
        .set('Origin', origin)
        .send({ mobile: identity.mobile });
      const unknown = await request(app)
        .post('/api/v1/auth/forgot-password')
        .set('Origin', origin)
        .send({ mobile: '09999999999' });
      expect(sending).toHaveBeenCalledOnce();
      expect(known.status).toBe(202);
      expect(known.body.data).toEqual(unknown.body.data);
      expect(known.headers['cache-control']).toBe('no-store');
    } finally {
      sending.mockRestore();
    }
  });

  it('proves guest, customer, administrator, and ownership boundaries', async () => {
    const customer = await registerVerified();
    const administrator = await registerVerified();
    await pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [
      administrator.userId,
    ]);
    const customerLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ identifier: customer.mobile, password: customer.password });
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({
        identifier: administrator.mobile,
        password: administrator.password,
      });
    const repository = new AuthRepository(pool);
    const tokenService = createTokenService({
      accessSecret: resolveSecret(config, 'ACCESS_TOKEN_SECRET'),
      refreshSecret: resolveSecret(config, 'REFRESH_TOKEN_SECRET'),
      accessTtlSeconds: config.ACCESS_TOKEN_TTL,
    });
    const authenticate = createAuthenticationMiddleware(
      tokenService,
      repository,
    );
    const harness = express();
    harness.use(requestContext(logger));
    harness.get('/admin', authenticate, requireRole('admin'), (_req, res) =>
      sendSuccess(res, { allowed: true }),
    );
    harness.get(
      '/owned/:ownerId',
      authenticate,
      requireOwnership((incoming) => {
        const ownerId = incoming.params.ownerId;
        return Array.isArray(ownerId) ? (ownerId[0] ?? '') : (ownerId ?? '');
      }),
      (_req, res) => sendSuccess(res, { allowed: true }),
    );
    harness.use(errorHandler(logger));
    const customerToken = customerLogin.body.data.accessToken as string;
    const adminToken = adminLogin.body.data.accessToken as string;

    expect((await request(harness).get('/admin')).status).toBe(401);
    expect(
      (
        await request(harness)
          .get('/admin')
          .set('Authorization', 'Bearer ' + customerToken)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(harness)
          .get('/admin')
          .set('Authorization', 'Bearer ' + adminToken)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(harness)
          .get('/owned/' + customer.userId)
          .set('Authorization', 'Bearer ' + customerToken)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(harness)
          .get('/owned/' + administrator.userId)
          .set('Authorization', 'Bearer ' + customerToken)
      ).status,
    ).toBe(403);
  });
});
