import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';

import { migrate, SCHEMA_VERSION } from './schema';

/** Rebuild the v2 shape: drop the v3 tables and rewind `user_version`. */
function rewindToV2(db: DatabaseSync): void {
  db.exec('DROP TABLE IF EXISTS note_tags');
  db.exec('DROP TABLE IF EXISTS tags');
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
});
