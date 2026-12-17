import { createHash } from 'node:crypto';
import type { Environment } from '../../config/environment.ts';

type SecretName =
  'ACCESS_TOKEN_SECRET' | 'REFRESH_TOKEN_SECRET' | 'OTP_HASH_SECRET';

/** Development derives separated keys from the local cookie secret; production requires explicit keys. */
export function resolveSecret(
  config: Environment,
  name: SecretName,
): Uint8Array {
  const explicit = config[name];
  return createHash('sha256')
    .update(explicit ?? config.COOKIE_SECRET)
    .update('\0petshop:')
    .update(name)
    .digest();
}
