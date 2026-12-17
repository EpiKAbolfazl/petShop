import { fileURLToPath } from 'node:url';
import { parseDatabaseEnvironment } from '../../config/environment.ts';
import { createLogger } from '../logging/logger.ts';
import { createDatabasePool } from './database.ts';
import { runSeeds } from './seed.ts';
import { provisionSeedAdministrator } from './seed-auth.ts';
import { normalizeMobile } from '../../modules/auth/auth.validation.ts';

const seedsDirectory = fileURLToPath(
  new URL('../../../seeds/', import.meta.url),
);

const logger = createLogger('info');
let pool;
try {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production seeding is disabled.');
  }
  const config = parseDatabaseEnvironment(process.env);
  pool = createDatabasePool(config, logger);
  const result = await runSeeds(pool, seedsDirectory);
  if (process.env.SEED_ADMIN_PASSWORD) {
    await provisionSeedAdministrator(pool, {
      mobile: normalizeMobile(process.env.SEED_ADMIN_MOBILE ?? ''),
      username: process.env.SEED_ADMIN_USERNAME ?? '',
      email: process.env.SEED_ADMIN_EMAIL ?? '',
      password: process.env.SEED_ADMIN_PASSWORD,
    });
  }
  logger.info(
    { appliedCount: result.applied.length },
    'Database seeds completed',
  );
} catch {
  logger.error({}, 'Database seeds failed');
  process.exitCode = 1;
} finally {
  await pool?.end().catch(() => undefined);
}
