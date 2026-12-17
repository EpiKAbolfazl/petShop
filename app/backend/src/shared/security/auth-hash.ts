import { createHmac, randomInt } from 'node:crypto';

export type OtpPurpose = 'mobile_verification' | 'password_recovery';

export function generateOtp(): string {
  return String(randomInt(100_000, 1_000_000));
}

export function createAuthHasher(secret: Uint8Array) {
  const digest = (value: string) =>
    createHmac('sha256', secret).update(value).digest('base64url');
  return {
    hashOtp(userId: string, purpose: OtpPurpose, code: string) {
      return digest('otp\0' + userId + '\0' + purpose + '\0' + code);
    },
    hashRateLimitKey(scope: string, value: string) {
      return digest('rate\0' + scope + '\0' + value);
    },
  };
}
