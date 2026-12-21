import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema/index.js';

export type Database = NodePgDatabase<typeof schema>;

export interface DatabaseClient {
  pool: Pool;
  db: Database;
}

export function resolvePgSsl(connectionString: string): { rejectUnauthorized: false } | undefined {
  const needsSsl =
    /supabase\.(co|com)|sslmode=require|ssl=true/i.test(connectionString) &&
    !/sslmode=disable/i.test(connectionString);
  return needsSsl ? { rejectUnauthorized: false } : undefined;
}

export function createDatabaseClient(connectionString: string): DatabaseClient {
  const pool = new Pool({
    connectionString,
    ssl: resolvePgSsl(connectionString),
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });
  pool.on('error', (err) => {
    console.error('Postgres pool idle client error:', err.message);
  });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export const DB_TOKEN = 'DRIZZLE_DB';
export const POOL_TOKEN = 'PG_POOL';
