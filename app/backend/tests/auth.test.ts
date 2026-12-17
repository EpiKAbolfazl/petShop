import { describe, expect, it } from 'vitest';
import {
  normalizeIdentifier,
  normalizeMobile,
} from '../src/modules/auth/auth.validation.ts';
import {
  getPasswordPolicyErrors,
  hashPassword,
  verifyPassword,
} from '../src/shared/security/password.ts';
import { createTokenService } from '../src/shared/security/tokens.ts';
import { KavenegarSmsProvider } from '../src/shared/sms/kavenegar.provider.ts';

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
