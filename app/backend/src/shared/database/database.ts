import {
  Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow,
} from 'pg';
import type { DatabaseEnvironment } from '../../config/environment.ts';
import type { Logger } from '../logging/logger.ts';
import { ApplicationError } from '../errors/application.error.ts';
import { mapDatabaseError } from './database.error.ts';

export interface DatabaseClient {
  query<Row extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: readonly unknown[],
  ): Promise<QueryResult<Row>>;
}

export function createDatabasePool(
  config: DatabaseEnvironment,
  logger: Logger,
): Pool {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: config.DATABASE_POOL_MAX,
    idleTimeoutMillis: config.DATABASE_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: config.DATABASE_CONNECTION_TIMEOUT_MS,
    application_name: 'petshop-api',
  });

  pool.on('error', () => {
    logger.error({}, 'Idle database client failed');
  });

  return pool;
}

export async function verifyDatabaseConnection(pool: Pool): Promise<void> {
  try {
    await pool.query('SELECT 1');
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

export async function queryDatabase<Row extends QueryResultRow>(
  client: DatabaseClient,
  text: string,
  values: readonly unknown[] = [],
): Promise<QueryResult<Row>> {
  try {
    return await client.query<Row>(text, values);
  } catch (error) {
    throw mapDatabaseError(error);
  }
}

export async function withDatabaseClient<Result>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    return await operation(client);
  } catch (error) {
    if (error instanceof ApplicationError) throw error;
    throw mapDatabaseError(error);
  } finally {
    client?.release();
  }
}

export async function withTransaction<Result>(
  pool: Pool,
  operation: (client: PoolClient) => Promise<Result>,
): Promise<Result> {
  return withDatabaseClient(pool, async (client) => {
    await client.query('BEGIN');
    try {
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}
