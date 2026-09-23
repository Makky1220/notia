import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { createDatabase } from './db/database';
import {
  exportMarkdownDirectory,
  importMarkdownDirectory,
} from './import-export';
import {
  createFolder,
  createNote,
  listFolders,
  listNotes,
} from './db/repositories';

describe('markdown import', () => {
  let db: DatabaseSync;
  let srcDir: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    srcDir = await fs.mkdtemp(join(tmpdir(), 'note-app-import-src-'));
    await fs.mkdir(join(srcDir, 'ideas', 'deep'), { recursive: true });
    await fs.writeFile(join(srcDir, 'welcome.md'), '# Welcome\n\nHello');
    await fs.writeFile(join(srcDir, 'ideas', 'roadmap.md'), '## Roadmap');
    await fs.writeFile(join(srcDir, 'ideas', 'deep', 'meta.md'), 'meta');
    await fs.writeFile(join(srcDir, 'notes.txt'), 'ignored');
  });

  afterEach(async () => {
    if (db.isOpen) db.close();
    await fs.rm(srcDir, { recursive: true, force: true });
  });

  it('imports markdown files recursively and mirrors folders', async () => {
    const summary = await importMarkdownDirectory(db, srcDir);
    expect(summary).toMatchObject({ imported: 3, skipped: 0, failed: 0 });

    const notes = listNotes(db);
    expect(notes.map((n) => n.title).sort()).toEqual([
      'meta',
      'roadmap',
      'welcome',
    ]);

    const folders = listFolders(db);
    expect(folders.map((f) => f.name).sort()).toEqual(['deep', 'ideas']);

    const ideas = folders.find((f) => f.name === 'ideas')!;
    const deep = folders.find((f) => f.name === 'deep')!;
    expect(deep.parentId).toBe(ideas.id);
  });

  it('skips notes that already exist with the same title', async () => {
    await importMarkdownDirectory(db, srcDir);
    const summary2 = await importMarkdownDirectory(db, srcDir);
    expect(summary2).toMatchObject({ imported: 0, skipped: 3, failed: 0 });
    expect(listNotes(db)).toHaveLength(3);
  });

  it('ignores non-markdown files', async () => {
    const summary = await importMarkdownDirectory(db, srcDir);
    expect(summary.imported).toBe(3);
    expect(listNotes(db).map((n) => n.title)).not.toContain('notes');
  });
});

describe('markdown export', () => {
  let db: DatabaseSync;
  let destDir: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    destDir = await fs.mkdtemp(join(tmpdir(), 'note-app-export-dest-'));
  });

  afterEach(async () => {
    if (db.isOpen) db.close();
    await fs.rm(destDir, { recursive: true, force: true });
  });

  it('writes notes mirroring the folder tree', async () => {
    const ideas = createFolder(db, { name: 'ideas', parentId: null });
    createNote(db, { title: 'welcome', content: 'hello', folderId: null });
    createNote(db, {
      title: 'roadmap',
      content: 'step 1\n',
      folderId: ideas.id,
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
    createNote(db, { title: 'a/b:c', content: 'x', folderId: null });
    await fs.writeFile(join(destDir, 'sub', 'keep.md'), 'old');

    const first = await exportMarkdownDirectory(db, destDir);
    expect(first.exported).toBe(1);
    expect(await fs.readFile(join(destDir, 'sub', 'keep.md'), 'utf-8')).toBe(
      'old',
    );
  });
});
