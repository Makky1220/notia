import { describe, expect, it } from 'vite-plus/test';
import { DatabaseSync } from 'node:sqlite';

import { migrate, SCHEMA_VERSION } from './schema';

/** Rebuild the v2 shape: drop the v3 tables, restore `notes` to its
 * pre-v4 shape (SQLite は ALTER TABLE DROP COLUMN に非対応), and rewind
 * `user_version`. */
function rewindToV2(db: DatabaseSync): void {
  db.exec('DROP TABLE IF EXISTS note_tags');
  db.exec('DROP TABLE IF EXISTS tags');
  db.exec('DROP TABLE notes');
  db.exec(`CREATE TABLE notes (
    id         TEXT PRIMARY KEY,
    folder_id  TEXT,
    title      TEXT NOT NULL,
    content    TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`);
  db.exec('CREATE INDEX idx_notes_folder ON notes(folder_id)');
  db.exec('CREATE INDEX idx_notes_deleted ON notes(deleted_at)');
  db.exec('PRAGMA user_version = 2');
}

describe('migrate', () => {
  it('creates tags and note_tags when upgrading a v2 database', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db);
    rewindToV2(db);

    const noteRows = db
      .prepare(
        `INSERT INTO notes (id, folder_id, title, content, created_at, updated_at)
         VALUES ('n1', NULL, 'kept', 'body', 1, 2)`,
      )
      .run();
    expect(noteRows.changes).toBe(1);

    migrate(db);

    const version = db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    expect(version.user_version).toBe(SCHEMA_VERSION);

    const tables = (
      db
        .prepare(
          `SELECT name FROM sqlite_master
           WHERE type = 'table' AND name IN ('tags', 'note_tags')`,
        )
        .all() as unknown as { name: string }[]
    ).map((row) => row.name);
    expect(tables.sort()).toEqual(['note_tags', 'tags']);

    const note = db
      .prepare('SELECT title, content FROM notes WHERE id = ?')
      .get('n1') as { title: string; content: string };
    expect(note).toEqual({ title: 'kept', content: 'body' });
    db.close();
  });

  it('is a no-op on a database already at the current version', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db);
    db.exec(
      `INSERT INTO tags (id, name, created_at, updated_at)
       VALUES ('t1', 'work', 1, 2)`,
    );

    migrate(db);

    const row = db.prepare('SELECT name FROM tags WHERE id = ?').get('t1') as {
      name: string;
    };
    expect(row.name).toBe('work');
    db.close();
  });

  /** Rebuild the v3 shape: drop the v4 columns and rewind `user_version`. */
  function rewindToV3(db: DatabaseSync): void {
    // SQLite は ALTER TABLE DROP COLUMN に非対応のため、v4 列を消すには
    // テーブル再作成が必要。テスト用の v3 形状へ戻す。
    db.exec('PRAGMA user_version = 3');
    db.exec(`CREATE TABLE notes_v3 (
      id         TEXT PRIMARY KEY,
      folder_id  TEXT,
      title      TEXT NOT NULL,
      content    TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    )`);
    db.exec(`INSERT INTO notes_v3 (id, folder_id, title, content, created_at, updated_at, deleted_at)
             SELECT id, folder_id, title, content, created_at, updated_at, deleted_at FROM notes`);
    db.exec('DROP TABLE notes');
    db.exec('ALTER TABLE notes_v3 RENAME TO notes');

    db.exec(`CREATE TABLE note_tags_v3 (
      id         TEXT PRIMARY KEY,
      note_id    TEXT NOT NULL,
      tag_id     TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted_at INTEGER
    )`);
    db.exec(`INSERT INTO note_tags_v3 (id, note_id, tag_id, created_at, updated_at, deleted_at)
             SELECT id, note_id, tag_id, created_at, updated_at, deleted_at FROM note_tags`);
    db.exec('DROP TABLE note_tags');
    db.exec('ALTER TABLE note_tags_v3 RENAME TO note_tags');
  }

  it('adds purged_at columns to notes and note_tags when upgrading a v3 database', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db);
    rewindToV3(db);

    db.prepare(
      `INSERT INTO notes (id, folder_id, title, content, created_at, updated_at, deleted_at)
       VALUES ('n1', NULL, 'kept', 'body', 1, 2, NULL)`,
    ).run();

    migrate(db);

    const version = db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    expect(version.user_version).toBe(SCHEMA_VERSION);

    const cols = (
      db.prepare(`PRAGMA table_info(notes)`).all() as unknown as {
        name: string;
      }[]
    ).map((c) => c.name);
    expect(cols).toContain('purged_at');

    const tagCols = (
      db.prepare(`PRAGMA table_info(note_tags)`).all() as unknown as {
        name: string;
      }[]
    ).map((c) => c.name);
    expect(tagCols).toContain('purged_at');

    const note = db
      .prepare('SELECT title, content, purged_at FROM notes WHERE id = ?')
      .get('n1') as { title: string; content: string; purged_at: null };
    expect(note).toEqual({ title: 'kept', content: 'body', purged_at: null });
    db.close();
  });

  it('adds a nullable, unique rel_path to notes when upgrading to v5', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db);

    db.prepare(
      `INSERT INTO notes (id, title, content, created_at, updated_at)
       VALUES ('n1', 'kept', 'body', 1, 2)`,
    ).run();

    // 既に最新版なので 2 回目の migrate は no-op。
    migrate(db);

    const version = db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    expect(version.user_version).toBe(SCHEMA_VERSION);

    const row = db
      .prepare('SELECT title, content, rel_path FROM notes WHERE id = ?')
      .get('n1') as { title: string; content: string; rel_path: string | null };
    expect(row).toEqual({ title: 'kept', content: 'body', rel_path: null });

    // 異なる rel_path を持つ行は共存でき、重複した非 NULL rel_path は UNIQUE 制約違反。
    db.prepare(`UPDATE notes SET rel_path = 'a.md' WHERE id = 'n1'`).run();
    db.prepare(
      `INSERT INTO notes (id, title, content, created_at, updated_at, rel_path)
       VALUES ('n2', 'other', '', 3, 4, 'b.md')`,
    ).run();

    expect(() =>
      db
        .prepare(
          `INSERT INTO notes (id, title, content, created_at, updated_at, rel_path)
           VALUES ('n3', 'dup', '', 5, 6, 'a.md')`,
        )
        .run(),
    ).toThrow();

    db.close();
  });
});
