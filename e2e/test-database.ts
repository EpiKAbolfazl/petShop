import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

export function openTestPool() {
  if (!process.env.TEST_DATABASE_URL) {
    loadEnvFile(fileURLToPath(new URL('../app/backend/.env', import.meta.url)));
  }
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (
    !databaseUrl ||
    !decodeURIComponent(new URL(databaseUrl).pathname).endsWith('_test')
  ) {
    throw new Error(
      'Browser fixtures require an isolated database ending in _test.',
    );
  }
  return new Pool({ connectionString: databaseUrl });
}
