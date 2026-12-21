import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { loadDotEnvIfPresent } from '../config/env.js';
import { resolvePgSsl } from './client.js';

export async function runMigrations(connectionString: string): Promise<void> {
  const pool = new Pool({
    connectionString,
    ssl: resolvePgSsl(connectionString),
    max: 2,
  });
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS _krikbuzz_migrations (
        filename text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const here = path.dirname(fileURLToPath(import.meta.url));
    const dir = [
      path.resolve(here, 'migrations'),
      path.resolve(here, '../../src/database/migrations'),
    ].find((p) => fsSync.existsSync(p));
    if (!dir) {
      throw new Error('Could not locate SQL migrations directory');
    }
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      const existing = await pool.query(
        'SELECT 1 FROM _krikbuzz_migrations WHERE filename = $1',
        [file],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        continue;
      }

      const sql = await fs.readFile(path.join(dir, file), 'utf8');
      await pool.query('BEGIN');
      try {
        await pool.query(sql);
        await pool.query('INSERT INTO _krikbuzz_migrations (filename) VALUES ($1)', [file]);
        await pool.query('COMMIT');
      } catch (err) {
        await pool.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  loadDotEnvIfPresent();
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required to run migrations');
    process.exit(1);
  }
  runMigrations(url)
    .then(() => {
      console.log('Migrations applied successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
