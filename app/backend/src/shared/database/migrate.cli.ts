import { fileURLToPath } from 'node:url';
import { parseDatabaseEnvironment } from '../../config/environment.ts';
import { createLogger } from '../logging/logger.ts';
import { createDatabasePool } from './database.ts';
import { runMigrations } from './migrate.ts';

const migrationsDirectory = fileURLToPath(
  new URL('../../../migrations/', import.meta.url),
);

const logger = createLogger('info');
let pool;
try {
  const config = parseDatabaseEnvironment(process.env);
  pool = createDatabasePool(config, logger);
  const result = await runMigrations(pool, migrationsDirectory);
  logger.info(
    { appliedCount: result.applied.length },
    'Database migrations completed',
  );
} catch {
  logger.error({}, 'Database migrations failed');
  process.exitCode = 1;
} finally {
  await pool?.end().catch(() => undefined);
}
