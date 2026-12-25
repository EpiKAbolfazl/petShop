import { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { parseEnvironment } from '../src/config/environment.ts';
import { AuthRepository } from '../src/modules/auth/auth.repository.ts';
import { AuthService } from '../src/modules/auth/auth.service.ts';
import type { OtpRecord, UserRecord } from '../src/modules/auth/auth.types.ts';
import {
  normalizeIdentifier,
  normalizeMobile,
} from '../src/modules/auth/auth.validation.ts';
import { createAuthHasher } from '../src/shared/security/auth-hash.ts';
import {
  getPasswordPolicyErrors,
  hashPassword,
  verifyPassword,
} from '../src/shared/security/password.ts';
import { createTokenService } from '../src/shared/security/tokens.ts';
import { KavenegarSmsProvider } from '../src/shared/sms/kavenegar.provider.ts';
import { FakeSmsProvider } from '../src/shared/sms/sms-provider.ts';

describe('mobile verification rules', () => {
  it.each(['expired', 'exhausted', 'incorrect', 'valid'] as const)(
    'handles a %s code with the appropriate transaction writes',
    async (state) => {
      const config = parseEnvironment({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://localhost/unused_test',
        WEB_ORIGIN: 'http://localhost:3000',
        COOKIE_SECRET: 'test-only-cookie-secret-for-unit-test',
      });
      const otpSecret = Buffer.alloc(32, 3);
      const code = '654321';
      const user: UserRecord = {
        id: '00000000-0000-4000-8000-000000000001',
        mobile: '09800000001',
        role: 'customer',
        status: 'active',
        mobileVerifiedAt: null,
        username: null,
        email: null,
        passwordHash: 'unused',
      };
      const otp: OtpRecord = {
        id: 'otp-fixture',
        userId: user.id,
        purpose: 'mobile_verification',
        codeHash: createAuthHasher(otpSecret).hashOtp(
          user.id,
          'mobile_verification',
          code,
        ),
        attemptCount: state === 'exhausted' ? 5 : 4,
        maxAttempts: 5,
        expiresAt: new Date(state === 'expired' ? 0 : '2099-01-01'),
        consumedAt: null,
        createdAt: new Date(0),
      };
      const pool = new Pool({ connectionString: config.DATABASE_URL });
      try {
        const repository = new AuthRepository(pool);
        vi.spyOn(repository, 'transaction').mockImplementation((operation) =>
          operation(pool),
        );
        vi.spyOn(repository, 'findUserByMobile').mockResolvedValue(user);
        vi.spyOn(repository, 'findOpenOtpForUpdate').mockResolvedValue(otp);
        const consume = vi.spyOn(repository, 'consumeOtp').mockResolvedValue();
        const recordFailure = vi
          .spyOn(repository, 'recordOtpFailure')
          .mockResolvedValue();
        const verify = vi
          .spyOn(repository, 'markMobileVerified')
          .mockResolvedValue();
        const service = new AuthService(
          config,
          repository,
          createTokenService({
            accessSecret: Buffer.alloc(32, 1),
            refreshSecret: Buffer.alloc(32, 2),
            accessTtlSeconds: 900,
          }),
          new FakeSmsProvider(),
          otpSecret,
        );

        const result = service.verifyMobile({
          mobile: user.mobile,
          code: state === 'incorrect' ? '000000' : code,
        });
        if (state === 'valid')
          await expect(result).resolves.toEqual({ verified: true });
        else
          await expect(result).rejects.toMatchObject({
            status: 400,
            code: 'INVALID_OTP',
          });

        expect(consume.mock.calls).toEqual(
          state === 'expired' || state === 'valid' ? [[pool, otp.id]] : [],
        );
        expect(recordFailure.mock.calls).toEqual(
          state === 'incorrect' ? [[pool, otp.id]] : [],
        );
        expect(verify.mock.calls).toEqual(
          state === 'valid' ? [[pool, user.id]] : [],
        );
      } finally {
        await pool.end();
      }
    },
  );
});

describe('authentication security utilities', () => {
  it.each([
    ['09123456789', '09123456789'],
    ['+989123456789', '09123456789'],
    ['00989123456789', '09123456789'],
    ['989123456789', '09123456789'],
  ])('normalizes Iranian mobile %s', (input, expected) => {
    expect(normalizeMobile(input)).toBe(expected);
  });

  it('normalizes login identifiers without changing username semantics', () => {
    expect(normalizeIdentifier(' USER.Name ')).toBe('user.name');
    expect(normalizeIdentifier('+989123456789')).toBe('09123456789');
  });

  it('hashes passwords with Argon2id and verifies without storing raw values', async () => {
    const password = 'SafePassword2026!';
    const hash = await hashPassword(password);
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain(password);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassword2026!', hash)).resolves.toBe(
      false,
    );
    await expect(verifyPassword(password, 'invalid-hash')).resolves.toBe(false);
  });

  it('rejects common, identifier-derived, and single-class passwords', () => {
    expect(getPasswordPolicyErrors('password1234', [])).not.toHaveLength(0);
    expect(
      getPasswordPolicyErrors('customer2026', ['customer']),
    ).not.toHaveLength(0);
    expect(getPasswordPolicyErrors('OnlyLettersHere', [])).not.toHaveLength(0);
    expect(getPasswordPolicyErrors('GoodPassword2026!', [])).toEqual([]);
  });

  it('signs scoped access tokens and creates verifiable opaque refresh tokens', async () => {
    const service = createTokenService({
      accessSecret: Buffer.alloc(32, 1),
      refreshSecret: Buffer.alloc(32, 2),
      accessTtlSeconds: 900,
    });
    const accessToken = await service.createAccessToken({
      userId: '00000000-0000-4000-8000-000000000001',
      role: 'customer',
    });
    await expect(service.verifyAccessToken(accessToken)).resolves.toEqual({
      userId: '00000000-0000-4000-8000-000000000001',
      role: 'customer',
    });
    const signatureStart = accessToken.lastIndexOf('.') + 1;
    const replacement = accessToken[signatureStart] === 'A' ? 'B' : 'A';
    const invalidToken =
      accessToken.slice(0, signatureStart) +
      replacement +
      accessToken.slice(signatureStart + 1);
    await expect(service.verifyAccessToken(invalidToken)).rejects.toThrow();
    const refresh = service.createRefreshToken();
    expect(service.parseRefreshToken(refresh.token)).toEqual({
      id: refresh.id,
      hash: refresh.hash,
    });
    expect(service.parseRefreshToken('invalid')).toBeNull();
  });
});

describe('Kavenegar provider', () => {
  it('uses VerifyLookup with form encoding and no sender field', async () => {
    let observedUrl = '';
    let observedBody = '';
    const fetchImplementation: typeof fetch = async (input, init) => {
      observedUrl = String(input);
      observedBody = String(init?.body);
      return new Response(
        JSON.stringify({
          return: { status: 200, message: 'ok' },
          entries: [{ messageid: 123 }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };
    const provider = new KavenegarSmsProvider(
      'test-api-key',
      'petshopVerify',
      fetchImplementation,
    );
    await provider.sendOtp({
      mobile: '09123456789',
      code: '123456',
      purpose: 'mobile_verification',
    });
    expect(observedUrl).toContain('/verify/lookup.json');
    const body = new URLSearchParams(observedBody);
    expect(body.get('receptor')).toBe('09123456789');
    expect(body.get('token')).toBe('123456');
    expect(body.get('template')).toBe('petshopVerify');
    expect(body.has('sender')).toBe(false);
  });

  it('maps provider and transport failures to a safe recoverable error', async () => {
    const rejected: typeof fetch = async () =>
      new Response(
        JSON.stringify({ return: { status: 424, message: 'private detail' } }),
        { status: 200 },
      );
    const provider = new KavenegarSmsProvider('secret', 'missing', rejected);
    await expect(
      provider.sendOtp({
        mobile: '09123456789',
        code: '123456',
        purpose: 'password_recovery',
      }),
    ).rejects.toMatchObject({ code: 'SMS_PROVIDER_UNAVAILABLE', status: 503 });
  });
});
