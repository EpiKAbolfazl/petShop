import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

const ARGON2_MEMORY_KIB = 19_456;
const ARGON2_PASSES = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LENGTH = 32;
const HASH_PATTERN =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/;

function derivePassword(
  password: string,
  nonce: Buffer,
  memory: number,
  passes: number,
  parallelism: number,
  tagLength: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: Buffer.from(password, 'utf8'),
        nonce,
        memory,
        passes,
        parallelism,
        tagLength,
      },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const hash = await derivePassword(
    password,
    nonce,
    ARGON2_MEMORY_KIB,
    ARGON2_PASSES,
    ARGON2_PARALLELISM,
    ARGON2_TAG_LENGTH,
  );
  return (
    '$argon2id$v=19$m=' +
    ARGON2_MEMORY_KIB +
    ',t=' +
    ARGON2_PASSES +
    ',p=' +
    ARGON2_PARALLELISM +
    '$' +
    nonce.toString('base64url') +
    '$' +
    hash.toString('base64url')
  );
}

export async function verifyPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  const match = HASH_PATTERN.exec(encodedHash);
  if (!match) return false;
  const [, memoryValue, passesValue, parallelismValue, nonceValue, hashValue] =
    match;
  if (
    !memoryValue ||
    !passesValue ||
    !parallelismValue ||
    !nonceValue ||
    !hashValue
  )
    return false;
  const expected = Buffer.from(hashValue, 'base64url');
  if (expected.length < 16 || expected.length > 64) return false;
  try {
    const actual = await derivePassword(
      password,
      Buffer.from(nonceValue, 'base64url'),
      Number(memoryValue),
      Number(passesValue),
      Number(parallelismValue),
      expected.length,
    );
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

const COMMON_PASSWORDS = new Set([
  '123456789012',
  'password1234',
  'qwerty123456',
  'admin1234567',
]);

export function getPasswordPolicyErrors(
  password: string,
  identifiers: readonly (string | null | undefined)[],
): string[] {
  const errors: string[] = [];
  const normalized = password.toLocaleLowerCase('en-US');
  if (COMMON_PASSWORDS.has(normalized)) errors.push('Password is too common.');
  if (!/[\p{L}]/u.test(password) || !/\d/u.test(password))
    errors.push('Password must contain a letter and a number.');
  if (
    identifiers.some((identifier) => {
      const value = identifier?.trim().toLocaleLowerCase('en-US');
      return Boolean(value && value.length >= 3 && normalized.includes(value));
    })
  )
    errors.push('Password must not contain an account identifier.');
  return errors;
}
