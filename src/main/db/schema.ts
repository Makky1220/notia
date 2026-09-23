import type { DatabaseSync } from 'node:sqlite';

/** Current schema version stored in `PRAGMA user_version`. */
export const SCHEMA_VERSION = 1;

const MIGRATIONS: string[] = [
  // v1: notes / folders / settings / sync_meta + FTS5 (trigram) on notes.
  `
  CREATE TABLE folders (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    parent_id  TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX idx_folders_parent ON folders(parent_id);
  CREATE INDEX idx_folders_deleted ON folders(deleted_at);

  CREATE TABLE notes (
    id         TEXT PRIMARY KEY,
    folder_id  TEXT,
    title      TEXT NOT NULL,
    content    TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX idx_notes_folder ON notes(folder_id);
  CREATE INDEX idx_notes_deleted ON notes(deleted_at);

  CREATE TABLE settings (
    user_id    TEXT PRIMARY KEY,
    data       TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE sync_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE VIRTUAL TABLE note_fts USING fts5(
    title,
    content,
    tokenize = 'trigram',
    content = 'notes',
    content_rowid = 'rowid'
  );

  CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
    INSERT INTO note_fts(rowid, title, content)
    VALUES (new.rowid, new.title, new.content);
  END;
  CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
    INSERT INTO note_fts(note_fts, rowid, title, content)
    VALUES ('delete', old.rowid, old.title, old.content);
  END;
  CREATE TRIGGER notes_au AFTER UPDATE ON notes BEGIN
    INSERT INTO note_fts(note_fts, rowid, title, content)
    VALUES ('delete', old.rowid, old.title, old.content);
    INSERT INTO note_fts(rowid, title, content)
    VALUES (new.rowid, new.title, new.content);
  END;
  `,
];

/** Apply pending migrations. Idempotent per `PRAGMA user_version`. */
export function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  let version = row?.user_version ?? 0;

  for (let i = version; i < SCHEMA_VERSION; i++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    version = i + 1;
  }
}
