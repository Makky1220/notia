import { createClient, type Client, type Config } from '@libsql/client';
import { app } from 'electron';
import { join } from 'path';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { loadSettings, type AppSettings } from '../settings';
import * as schema from './schema';

let client: Client | null = null;
let db: LibSQLDatabase<typeof schema> | null = null;
let useSync = false;

export function resolveDbPath(): string {
  return join(app.getPath('userData'), 'note-app.db');
}

function toFileUrl(path: string): string {
  return `file:${path.replace(/\\/g, '/')}`;
}

export function getClient(): Client {
  if (!client) {
    throw new Error('database not initialized');
  }
  return client;
}

export function getDb(): LibSQLDatabase<typeof schema> {
  if (!db) {
    throw new Error('database not initialized');
  }
  return db;
}

export function isInitialized(): boolean {
  return client !== null && db !== null;
}

async function applyPragmas(c: Client): Promise<void> {
  await c.execute('PRAGMA foreign_keys = ON;');
}

export async function initWithConfig(config: Config): Promise<void> {
  await closeDb();
  client = createClient(config);
  await applyPragmas(client);
  db = drizzle({ client, schema });
  useSync = !!config.syncUrl;
}

export async function initDb(): Promise<void> {
  const settings = (await loadSettings()) as AppSettings | null;
  const config: Config = {
    url: toFileUrl(resolveDbPath()),
    offline: true,
    syncInterval: 60,
  };
  if (settings?.tursoDatabaseUrl) {
    config.syncUrl = settings.tursoDatabaseUrl;
    const token = settings.tursoAuthToken || '';
    if (token) {
      config.authToken = token;
    }
  }
  await initWithConfig(config);
}

export async function closeDb(): Promise<void> {
  if (client) {
    try {
      await client.close();
    } catch {
      // closing an already-closed client is a no-op failure to ignore
    }
  }
  client = null;
  db = null;
  useSync = false;
}

export async function syncNow(): Promise<void> {
  if (!client || !useSync) return;
  try {
    await client.sync();
  } catch {
    // offline: sync is best-effort
  }
}
