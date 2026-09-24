import { app } from 'electron';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { migrate } from './schema';

const DB_FILE_NAME = 'notes.db';

/** Open (creating if needed) the application database with sane pragmas. */
export function createDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  migrate(db);
  return db;
}

let singleton: DatabaseSync | null = null;

/** Lazily created singleton backed by the app's userData directory. */
export function getDatabase(): DatabaseSync {
  if (!singleton) {
    singleton = createDatabase(join(app.getPath('userData'), DB_FILE_NAME));
  }
  return singleton;
}

/** Close and release the singleton (used by tests). */
export function closeDatabase(): void {
  if (singleton) {
    singleton.close();
    singleton = null;
  }
}
