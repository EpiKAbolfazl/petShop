import { createApp } from './app.ts';
import { parseEnvironment } from './config/environment.ts';
import { createLogger } from './shared/logging/logger.ts';
import { startServer } from './server-lifecycle.ts';
import {
  createDatabasePool,
  verifyDatabaseConnection,
} from './shared/database/database.ts';
import type { Pool } from 'pg';

let databasePool: Pool | undefined;
try {
  const config = parseEnvironment(process.env);
  const logger = createLogger(config.LOG_LEVEL);
  const pool = createDatabasePool(config, logger);
  databasePool = pool;
  await verifyDatabaseConnection(pool);
  startServer(createApp(config, logger, { pool }), config, logger, () =>
    pool.end(),
  );
} catch (error) {
  await databasePool?.end().catch(() => undefined);
  // Configuration errors list field names only; values and internal errors stay private.
  const message =
    error instanceof Error &&
    error.message.startsWith('Invalid environment configuration:')
      ? error.message
      : 'Server startup failed.';
  process.stderr.write(JSON.stringify({ level: 'error', message }) + '\n');
  process.exitCode = 1;
}
