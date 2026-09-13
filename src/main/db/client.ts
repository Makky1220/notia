import { copyFile, rm } from 'fs/promises';
import { createClient, type Client, type Config } from '@libsql/client';
import { app } from 'electron';
import { dirname, join } from 'path';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { loadSettings, type AppSettings } from '../settings';
import * as schema from './schema';

let client: Client | null = null;
let db: LibSQLDatabase<typeof schema> | null = null;
let useSync = false;

export interface SyncStatus {
  /** Whether complete sync credentials (URL + token) are configured. */
  configured: boolean;
  /** remote = an embedded replica client is open, local = local-only fallback. */
  mode: 'local' | 'remote';
  /** Whether the last sync / init operation succeeded. */
  ok: boolean;
  /** Non-null when the last operation failed (auth, network, replica state). */
  error: string | null;
  /** True when initDb auto-recovered a corrupted local replica. */
  recovered: boolean;
}

const DEFAULT_SYNC_STATUS: SyncStatus = {
  configured: false,
  mode: 'local',
  ok: true,
  error: null,
  recovered: false,
};

let syncStatus: SyncStatus = { ...DEFAULT_SYNC_STATUS };

export function getSyncStatus(): SyncStatus {
  return { ...syncStatus };
}

export function isSyncConfigComplete(
  settings: Pick<AppSettings, 'tursoDatabaseUrl' | 'tursoAuthToken'> | null,
): boolean {
  const url = settings?.tursoDatabaseUrl?.trim() ?? '';
  const token = settings?.tursoAuthToken?.trim() ?? '';
  if (!url || !token) return false;
  return url.startsWith('libsql://');
}

export function isInvalidLocalStateError(error: unknown): boolean {
  const message = String((error as Error)?.message ?? error);
  return (
    message.includes('InvalidLocalState') ||
    message.includes('db file exists but metadata file does not')
  );
}

export function resolveDbPath(): string {
  return join(app.getPath('userData'), 'note-app.db');
}

function toFileUrl(path: string): string {
  return `file:${path.replace(/\\/g, '/')}`;
}

function baseConfig(): Config {
  return {
    url: toFileUrl(resolveDbPath()),
    offline: true,
    syncInterval: 60,
  };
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

/**
 * Removes the local replica artifacts so libsql can re-pull fresh from the
 * remote. The db file is copied to a timestamped backup before removal so
 * local-only rows are never silently destroyed.
 */
export async function resetLocalReplica(): Promise<boolean> {
  const dbPath = resolveDbPath();
  const baseName = dbPath.split(/[\\/]/).pop() ?? 'note-app.db';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${dbPath}.backup-${stamp}`;
  const artifacts = [
    dbPath,
    `${dbPath}.blob_storage`,
    `${dbPath}.sync`,
    join(dirname(dbPath), `${baseName}-client_wal_index`),
    `${dbPath}-wal`,
    `${dbPath}-shm`,
    `${dbPath}-journal`,
  ];
  try {
    await closeDb();
    let backupOk = true;
    try {
      await copyFile(dbPath, backupPath);
    } catch (copyError) {
      const code = (copyError as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        // Nothing to back up — the db file itself is already gone.
        backupOk = true;
      } else {
        console.error(
          '[note-app] failed to back up local replica before reset:',
          copyError,
        );
        backupOk = false;
      }
    }
    // Never delete the only recoverable copy if the backup failed; abort
    // recovery so the original stays available for manual handling.
    if (!backupOk) return false;
    for (const artifact of artifacts) {
      await rm(artifact, { recursive: true, force: true });
    }
    return true;
  } catch {
    return false;
  }
}

export async function initDb(): Promise<void> {
  const settings = (await loadSettings()) as AppSettings | null;
  const complete = isSyncConfigComplete(settings);
  const config = baseConfig();
  if (complete && settings) {
    config.syncUrl = settings.tursoDatabaseUrl.trim();
    config.authToken = settings.tursoAuthToken.trim();
  }

  syncStatus = {
    configured: complete,
    mode: complete ? 'remote' : 'local',
    ok: true,
    error: null,
    recovered: false,
  };

  try {
    await initWithConfig(config);
    return;
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    syncStatus.ok = false;
    syncStatus.error = message;

    if (complete && isInvalidLocalStateError(error)) {
      if (await resetLocalReplica()) {
        try {
          await initWithConfig(config);
          syncStatus.ok = true;
          syncStatus.error = null;
          syncStatus.recovered = true;
          return;
        } catch (retryError) {
          syncStatus.ok = false;
          syncStatus.error = String(
            (retryError as Error)?.message ?? retryError,
          );
        }
      }
    }

    // Fall back to a working local-only client so the app keeps functioning.
    // If even the local-only open fails, record the precise status and let the
    // caller decide — never unwind with a silently stale client/db state.
    try {
      await initWithConfig(baseConfig());
      syncStatus.mode = 'local';
    } catch (fallbackError) {
      syncStatus = {
        ...syncStatus,
        mode: 'local',
        ok: false,
        error: String((fallbackError as Error)?.message ?? fallbackError),
      };
      throw fallbackError;
    }
  }
}

export async function syncNow(): Promise<SyncStatus> {
  if (!client || !useSync) {
    syncStatus = { ...DEFAULT_SYNC_STATUS, configured: syncStatus.configured };
    return getSyncStatus();
  }
  try {
    await client.sync();
    syncStatus = {
      configured: true,
      mode: 'remote',
      ok: true,
      error: null,
      recovered: syncStatus.recovered,
    };
  } catch (error) {
    syncStatus = {
      configured: true,
      mode: 'remote',
      ok: false,
      error: String((error as Error)?.message ?? error),
      recovered: syncStatus.recovered,
    };
  }
  return getSyncStatus();
}
