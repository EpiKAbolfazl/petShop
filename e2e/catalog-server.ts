import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app/backend/src/app.ts';
import { parseEnvironment } from '../app/backend/src/config/environment.ts';
import {
  createDatabasePool,
  verifyDatabaseConnection,
} from '../app/backend/src/shared/database/database.ts';
import { runMigrations } from '../app/backend/src/shared/database/migrate.ts';
import { runSeeds } from '../app/backend/src/shared/database/seed.ts';
import { createLogger } from '../app/backend/src/shared/logging/logger.ts';

function testDatabaseUrl(value: string | undefined) {
  if (value) {
    try {
      const url = new URL(value);
      if (
        ['postgres:', 'postgresql:'].includes(url.protocol) &&
        decodeURIComponent(url.pathname).endsWith('_test')
      ) {
        return value;
      }
    } catch {
      // Keep connection details out of the startup error.
    }
  }
  throw new Error(
    'Set TEST_DATABASE_URL to a PostgreSQL database ending in _test.',
  );
}

const config = parseEnvironment({
  NODE_ENV: 'test',
  DATABASE_URL: testDatabaseUrl(process.env.TEST_DATABASE_URL),
  API_PORT: process.env.PETSHOP_E2E_API_PORT,
  WEB_ORIGIN: process.env.PETSHOP_E2E_WEB_ORIGIN,
  COOKIE_SECRET: randomBytes(32).toString('hex'),
  SMS_PROVIDER: 'fake',
  FAKE_SMS_CODE: '654321',
  OTP_TTL_SECONDS: '60',
  OTP_RESEND_COOLDOWN_SECONDS: '30',
  LOG_LEVEL: 'silent',
});
const logger = createLogger(config.LOG_LEVEL);
const pool = createDatabasePool(config, logger);

try {
  await verifyDatabaseConnection(pool);
  await runMigrations(
    pool,
    fileURLToPath(new URL('../app/backend/migrations/', import.meta.url)),
  );
  await runSeeds(
    pool,
    fileURLToPath(new URL('../app/backend/seeds/', import.meta.url)),
  );

  const server = createServer(createApp(config, logger, { pool }));
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.API_PORT, '127.0.0.1', resolve);
  });

  function handleShutdown() {
    server.close(() => {
      void pool.end();
    });
  }

  process.once('SIGINT', handleShutdown);
  process.once('SIGTERM', handleShutdown);
} catch (error) {
  await pool.end();
  throw error;
}
