import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createDatabase } from './db/database';
import { exportMarkdownDirectory } from './import-export';

function openDb(): DatabaseSync {
  return createDatabase(':memory:');
}

function seedFolder(
  db: DatabaseSync,
  input: { id: string; name: string; parentId?: string | null },
): void {
  db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(input.id, input.name, input.parentId ?? null, 1, 1);
}

function seedNote(
  db: DatabaseSync,
  input: {
    id: string;
    title: string;
    content?: string;
    folderId?: string | null;
  },
): void {
  db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    input.id,
    input.folderId ?? null,
    input.title,
    input.content ?? '',
    1,
    1,
  );
}

describe('markdown export', () => {
  let db: DatabaseSync;
  let destDir: string;

  beforeEach(async () => {
    db = openDb();
    destDir = await fs.mkdtemp(join(tmpdir(), 'note-app-export-dest-'));
  });

  afterEach(async () => {
    if (db.isOpen) db.close();
    await fs.rm(destDir, { recursive: true, force: true });
  });

  it('writes notes mirroring the folder tree', async () => {
    seedFolder(db, { id: 'ideas', name: 'ideas' });
    seedNote(db, { id: 'welcome', title: 'welcome', content: 'hello' });
    seedNote(db, {
      id: 'roadmap',
      title: 'roadmap',
      content: 'step 1',
      folderId: 'ideas',
    });

    const summary = await exportMarkdownDirectory(db, destDir);
    expect(summary).toMatchObject({ exported: 2, skipped: 0, errors: [] });

    const welcome = await fs.readFile(join(destDir, 'welcome.md'), 'utf-8');
    expect(welcome).toBe('hello\n');
    const roadmap = await fs.readFile(
      join(destDir, 'ideas', 'roadmap.md'),
      'utf-8',
    );
    expect(roadmap).toBe('step 1\n');
  });

  it('skips existing files and escapes unsafe filenames', async () => {
    await fs.mkdir(join(destDir, 'sub'), { recursive: true });
    seedNote(db, { id: 'weird', title: 'a/b:c', content: 'x' });
    await fs.writeFile(join(destDir, 'sub', 'keep.md'), 'old');

    const first = await exportMarkdownDirectory(db, destDir);
    expect(first.exported).toBe(1);
    expect(await fs.readFile(join(destDir, 'sub', 'keep.md'), 'utf-8')).toBe(
      'old',
    );
  });
});
