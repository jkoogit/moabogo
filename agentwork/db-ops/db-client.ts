import { Client } from 'pg';
import type { DbConfig } from './db-config.ts';

export interface DbQueryResult<Row = Record<string, unknown>> {
  rows: Row[];
}

export interface DbClient {
  query<Row = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<DbQueryResult<Row>>;
  end(): Promise<void>;
}

/**
 * Create and connect a single PostgreSQL client with a 5s connection timeout.
 */
export async function createDbClient(config: DbConfig): Promise<DbClient> {
  const client = new Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 5000,
    application_name: 'moabogo-db-ops',
  });
  await client.connect();
  return client;
}
