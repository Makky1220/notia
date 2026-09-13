import { createHash } from 'node:crypto';
import type { Client } from '@libsql/client';

export interface Migration {
  name: string;
  sql: string;
}

const migrationFiles = import.meta.glob<string>('../../drizzle/*.sql', {
  eager: true,
  query: '?raw',
  import: 'default',
});

export function collectMigrations(): Migration[] {
  return Object.entries(migrationFiles)
    .map(([path, sql]) => ({
      name: path.split('/').pop() ?? path,
      sql,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function hash(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

async function wasApplied(client: Client, hash: string): Promise<boolean> {
  const result = await client.execute({
    sql: 'SELECT 1 FROM __drizzle_migrations WHERE hash = ?',
    args: [hash],
  });
  return result.rows.length > 0;
}

/**
 * Applies pending migrations inside explicit transactions so the bundle
 * works for both local SQLite files and libsql embedded replicas, where
 * multi-statement batches are not reliably routed through the write path.
 */
export async function runMigrations(client: Client): Promise<void> {
  await client.execute(
    `CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hash TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL
    )`,
  );

  for (const migration of collectMigrations()) {
    const h = hash(migration.sql);
    if (await wasApplied(client, h)) continue;

    const statements = migration.sql
      .split('--> statement-breakpoint')
      .map((statement) => statement.trim())
      .filter((statement) => statement.length > 0);
    if (statements.length === 0) continue;

    await client.execute('BEGIN');
    try {
      for (const statement of statements) {
        await client.execute(statement);
      }
      await client.execute({
        sql: 'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
        args: [h, Date.now()],
      });
      await client.execute('COMMIT');
    } catch (error) {
      try {
        await client.execute('ROLLBACK');
      } catch {
        // transaction already ended by the failing statement
      }
      throw error;
    }
  }
}