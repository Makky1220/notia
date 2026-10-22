import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { migrate } from '../db/schema';
import { migrateDatabaseToVault } from './migrate';
import { readVaultFile, scanVault, type VaultFileRead } from './vault-store';

let root: string;
let db: DatabaseSync;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-migrate-'));
  db = new DatabaseSync(':memory:');
  migrate(db);
});

afterEach(async () => {
  db.close();
  await fs.rm(root, { recursive: true, force: true });
});

interface SeedNote {
  id: string;
  title: string;
  folderId?: string | null;
  content?: string;
  createdAt?: number;
  updatedAt?: number;
  deletedAt?: number | null;
  purgedAt?: number | null;
}

function seedNote(note: SeedNote): void {
  db.prepare(
    `INSERT INTO notes
       (id, folder_id, title, content, created_at, updated_at, deleted_at, purged_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    note.id,
    note.folderId ?? null,
    note.title,
    note.content ?? '',
    note.createdAt ?? 1000,
    note.updatedAt ?? 2000,
    note.deletedAt ?? null,
    note.purgedAt ?? null,
  );
}

function seedFolder(id: string, name: string, parentId: string | null): void {
  db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at)
     VALUES (?, ?, ?, 1, 1)`,
  ).run(id, name, parentId);
}

function seedTag(
  id: string,
  name: string,
  deletedAt: number | null = null,
): void {
  db.prepare(
    `INSERT INTO tags (id, name, created_at, updated_at, deleted_at)
     VALUES (?, ?, 1, 1, ?)`,
  ).run(id, name, deletedAt);
}

function linkTag(
  noteId: string,
  tagId: string,
  deletedAt: number | null = null,
): void {
  db.prepare(
    `INSERT INTO note_tags (id, note_id, tag_id, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, 1, 1, ?)`,
  ).run(`${noteId}:${tagId}`, noteId, tagId, deletedAt);
}

async function readNote(relPath: string): Promise<VaultFileRead> {
  const read = await readVaultFile(root, relPath);
  if (!read.ok) throw new Error(`expected ${relPath} to be readable`);
  return read;
}

async function readRaw(relPath: string): Promise<string> {
  return fs.readFile(path.join(root, relPath), 'utf-8');
}

describe('migrateDatabaseToVault', () => {
  it('exports a note as <title>.md with id/created/updated and its body', async () => {
    seedNote({
      id: 'n1',
      title: 'Hello World',
      content: 'line one\nline two\n',
      createdAt: 111,
      updatedAt: 222,
    });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary).toEqual({ exported: 1, skipped: 0, errors: [] });
    expect(await scanVault(root)).toEqual(['Hello World.md']);
    expect(await readRaw('Hello World.md')).toBe(
      '---\nid: n1\ncreated: 111\nupdated: 222\n---\nline one\nline two\n',
    );
    const read = await readNote('Hello World.md');
    expect(read.data).toEqual({ id: 'n1', created: 111, updated: 222 });
    expect(read.body).toBe('line one\nline two\n');
  });

  it('mirrors the whole folder chain as nested directories', async () => {
    seedFolder('f1', 'Projects', null);
    seedFolder('f2', 'Work', 'f1');
    seedFolder('f3', '2026', 'f2');
    seedNote({ id: 'n1', title: 'plan', folderId: 'f3' });

    await migrateDatabaseToVault(db, root);

    expect(await scanVault(root)).toEqual(['Projects/Work/2026/plan.md']);
  });

  it('sanitizes folder segments so names cannot contain separators', async () => {
    seedFolder('f1', 'a/b', null);
    seedNote({ id: 'n1', title: 'note', folderId: 'f1' });

    await migrateDatabaseToVault(db, root);

    expect(await scanVault(root)).toEqual(['a-b/note.md']);
  });

  it('stops a folder cycle instead of looping forever', async () => {
    seedFolder('f1', 'A', 'f2');
    seedFolder('f2', 'B', 'f1');
    seedNote({ id: 'n1', title: 'note', folderId: 'f1' });

    await migrateDatabaseToVault(db, root);

    expect(await scanVault(root)).toEqual(['B/A/note.md']);
  });

  it('exports tag names from tags and note_tags, excluding deleted rows', async () => {
    seedNote({ id: 'n1', title: 'tagged' });
    seedTag('t1', 'work');
    seedTag('t2', 'legacy', 999);
    seedTag('t3', 'archive');
    linkTag('n1', 't1');
    linkTag('n1', 't2'); // deleted tag → excluded
    linkTag('n1', 't3', 999); // deleted link → excluded

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary.exported).toBe(1);
    const read = await readNote('tagged.md');
    expect(read.data.tags).toEqual(['work']);
  });

  it('keeps an active tag reachable through a case-insensitive first spelling', async () => {
    seedNote({ id: 'n1', title: 'tagged' });
    seedTag('t1', 'Work');
    linkTag('n1', 't1');

    await migrateDatabaseToVault(db, root);

    expect((await readNote('tagged.md')).data.tags).toEqual(['Work']);
  });

  it('exports trashed notes with a deleted marker', async () => {
    seedNote({
      id: 'n1',
      title: 'gone',
      content: 'old body',
      createdAt: 1,
      updatedAt: 2,
      deletedAt: 500,
    });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary.exported).toBe(1);
    const read = await readNote('gone.md');
    expect(read.data.deleted).toBe(500);
    expect(read.body).toBe('old body');
    expect(await readRaw('gone.md')).toBe(
      '---\nid: n1\ncreated: 1\nupdated: 2\ndeleted: 500\n---\nold body',
    );
  });

  it('never exports purged notes', async () => {
    seedNote({ id: 'n1', title: 'purged', purgedAt: 900 });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary).toEqual({ exported: 0, skipped: 0, errors: [] });
    expect(await scanVault(root)).toEqual([]);
  });

  it('omits tags and deleted when they are empty', async () => {
    seedNote({ id: 'n1', title: 'plain', content: 'body' });

    await migrateDatabaseToVault(db, root);

    const raw = await readRaw('plain.md');
    expect(raw).toBe('---\nid: n1\ncreated: 1000\nupdated: 2000\n---\nbody');
    expect(raw).not.toContain('tags:');
    expect(raw).not.toContain('deleted:');
  });

  it('is idempotent: a second run exports nothing and leaves files unchanged', async () => {
    seedNote({ id: 'n1', title: 'stable', content: 'body\n' });

    const first = await migrateDatabaseToVault(db, root);
    const before = await readRaw('stable.md');
    const second = await migrateDatabaseToVault(db, root);

    expect(first).toEqual({ exported: 1, skipped: 0, errors: [] });
    expect(second).toEqual({ exported: 0, skipped: 1, errors: [] });
    expect(await readRaw('stable.md')).toBe(before);
  });

  it('gives duplicate titles in one folder distinct files', async () => {
    seedNote({ id: 'a', title: 'Dup', content: 'first' });
    seedNote({ id: 'b', title: 'Dup', content: 'second' });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary.exported).toBe(2);
    expect(await scanVault(root)).toEqual(['Dup (2).md', 'Dup.md']);
    expect((await readNote('Dup.md')).body).toBe('first');
    expect((await readNote('Dup (2).md')).body).toBe('second');
  });

  it('skips a note whose id already exists in the vault (external file)', async () => {
    const external = '---\nid: n1\n---\nexternal body\n';
    await fs.writeFile(path.join(root, 'external.md'), external, 'utf-8');
    seedNote({ id: 'n1', title: 'in db', content: 'db body' });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary).toEqual({ exported: 0, skipped: 1, errors: [] });
    expect(await scanVault(root)).toEqual(['external.md']);
    expect(await readRaw('external.md')).toBe(external);
  });

  it('does not overwrite an unparseable vault file with the same title', async () => {
    await fs.writeFile(
      path.join(root, 'Note.md'),
      'no frontmatter here',
      'utf-8',
    );
    seedNote({ id: 'n1', title: 'Note', content: 'db body' });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary.exported).toBe(1);
    expect(await readRaw('Note.md')).toBe('no frontmatter here');
    expect((await readNote('Note (2).md')).body).toBe('db body');
  });

  it('records a per-note failure without aborting the rest', async () => {
    seedFolder('bad', '..', null);
    seedNote({ id: 'bad-note', title: 'Broken', folderId: 'bad' });
    seedNote({ id: 'good-note', title: 'Fine', content: 'ok' });

    const summary = await migrateDatabaseToVault(db, root);

    expect(summary.exported).toBe(1);
    expect(summary.skipped).toBe(0);
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]).toContain('Broken');
    expect(summary.errors[0]).toContain('bad-note');
    expect(await scanVault(root)).toEqual(['Fine.md']);
  });
});
