import { describe, expect, it } from 'vitest';
import { parseEnvironment } from '../src/config/environment.ts';
const valid = {
  WEB_ORIGIN: 'http://localhost:3000',
  COOKIE_SECRET: 'test-only-cookie-secret-at-least-32-characters',
  DATABASE_URL: 'postgresql://localhost:5432/pet_shop',
};
describe('environment configuration', () => {
  it('applies defaults and parses exact origin lists', () => {
    expect(
      parseEnvironment({
        ...valid,
        WEB_ORIGIN: 'http://localhost:3000, https://store.example',
      }),
    ).toMatchObject({
      API_PORT: 4000,
      WEB_ORIGIN: ['http://localhost:3000', 'https://store.example'],
      DATABASE_POOL_MAX: 10,
    });
  });
  it.each([
    { API_PORT: '0' },
    { API_PORT: 'abc' },
    { COOKIE_SECRET: 'private-value' },
    { WEB_ORIGIN: '*' },
    { WEB_ORIGIN: 'http://localhost:3000/path' },
    { NODE_ENV: 'invalid' },
    { LOG_LEVEL: 'invalid' },
    { BODY_LIMIT_BYTES: '0' },
    { SHUTDOWN_TIMEOUT_MS: '-1' },
    { DATABASE_URL: 'https://localhost/pet_shop' },
    { DATABASE_POOL_MAX: '0' },
    { DATABASE_IDLE_TIMEOUT_MS: '0' },
    { DATABASE_CONNECTION_TIMEOUT_MS: '0' },
    { NODE_ENV: 'production' },
  ])('rejects invalid settings without exposing values: %j', (override) => {
    expect(() => parseEnvironment({ ...valid, ...override })).toThrow(
      'Invalid environment configuration:',
    );
    try {
      parseEnvironment({ ...valid, ...override });
    } catch (error) {
      expect(String(error)).not.toContain('private-value');
    }
  });
  it('requires explicit origin and cookie secret', () => {
    expect(() => parseEnvironment({})).toThrow(
      'WEB_ORIGIN, COOKIE_SECRET, DATABASE_URL',
    );
  });
  it('accepts production HTTPS', () => {
    expect(
      parseEnvironment({
        ...valid,
        NODE_ENV: 'production',
        WEB_ORIGIN: 'https://store.example',
        ACCESS_TOKEN_SECRET: 'access-secret-at-least-32-characters-long',
        REFRESH_TOKEN_SECRET: 'refresh-secret-at-least-32-characters-long',
        OTP_HASH_SECRET: 'otp-hash-secret-at-least-32-characters-long',
        SMS_PROVIDER: 'kavenegar',
        KAVENEGAR_API_KEY: 'test-key',
        KAVENEGAR_TEMPLATE: 'petshopVerify',
      }).NODE_ENV,
    ).toBe('production');
  });

  it('requires Kavenegar settings when that provider is selected', () => {
    expect(() =>
      parseEnvironment({ ...valid, SMS_PROVIDER: 'kavenegar' }),
    ).toThrow('KAVENEGAR_API_KEY, KAVENEGAR_TEMPLATE');
  });
});
