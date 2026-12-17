import type { DatabaseClient } from './database.ts';
import { queryDatabase } from './database.ts';
import { getPasswordPolicyErrors, hashPassword } from '../security/password.ts';

const SEED_ADMIN_ID = '00000000-0000-4000-8000-000000000001';

export interface SeedAdministratorInput {
  mobile: string;
  username: string;
  email: string;
  password: string;
}

/** Enable the synthetic local administrator only when credentials are explicitly supplied. */
export async function provisionSeedAdministrator(
  client: DatabaseClient,
  input: SeedAdministratorInput,
): Promise<void> {
  if (!/^09\d{9}$/.test(input.mobile))
    throw new Error('Invalid seed administrator configuration.');
  if (!/^[A-Za-z0-9_.-]{3,64}$/.test(input.username))
    throw new Error('Invalid seed administrator configuration.');
  if (!/^\S+@\S+\.\S+$/.test(input.email) || input.email.length > 320)
    throw new Error('Invalid seed administrator configuration.');
  if (
    input.password.length < 12 ||
    input.password.length > 128 ||
    getPasswordPolicyErrors(input.password, [
      input.mobile,
      input.username,
      input.email,
    ]).length > 0
  )
    throw new Error('Invalid seed administrator configuration.');
  const passwordHash = await hashPassword(input.password);
  const result = await queryDatabase(
    client,
    `UPDATE users
     SET mobile = $2, username = $3, email = lower($4), password_hash = $5,
         mobile_verified_at = COALESCE(mobile_verified_at, now()),
         status = 'active', deleted_at = NULL
     WHERE id = $1 AND role = 'admin'`,
    [SEED_ADMIN_ID, input.mobile, input.username, input.email, passwordHash],
  );
  if (result.rowCount !== 1)
    throw new Error('Seed administrator record is unavailable.');
}
