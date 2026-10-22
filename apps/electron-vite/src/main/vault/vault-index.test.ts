import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { migrate } from '../db/schema';
import { rebuildVaultIndex } from './vault-index';
import { readVaultFile } from './vault-store';

let root: string;
let db: DatabaseSync;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-index-'));
  db = new DatabaseSync(':memory:');
  migrate(db);
});

afterEach(async () => {
  db.close();
  await fs.rm(root, { recursive: true, force: true });
});

async function putFile(rel: string, content: string): Promise<void> {
  const abs = path.join(root, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, 'utf-8');
}

interface NoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  rel_path: string;
}

function noteRows(): NoteRow[] {
  return db
    .prepare(
      `SELECT id, folder_id, title, content, created_at, updated_at,
              deleted_at, rel_path
       FROM notes ORDER BY rel_path`,
    )
    .all() as unknown as NoteRow[];
}

interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: number;
  updated_at: number;
}

function folderRows(): FolderRow[] {
  return db
    .prepare(
      `SELECT id, name, parent_id, created_at, updated_at
       FROM folders ORDER BY id`,
    )
    .all() as unknown as FolderRow[];
}

function tableCounts(): {
  notes: number;
  folders: number;
  tags: number;
  noteTags: number;
} {
  const count = (table: string): number =>
    (
      db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
        n: number;
      }
    ).n;
  return {
    notes: count('notes'),
    folders: count('folders'),
    tags: count('tags'),
    noteTags: count('note_tags'),
  };
}

describe('rebuildVaultIndex', () => {
  it('indexes nested notes with filename titles and body content', async () => {
    await putFile('a.md', '---\nid: n-a\n---\nroot body\n');
    await putFile(
      'projects/work/plan.md',
      '---\nid: n-plan\n---\n# Plan\n\ndetails\n',
    );

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(2);
    const rows = noteRows();
    expect(rows.find((r) => r.rel_path === 'a.md')).toMatchObject({
      title: 'a',
      folder_id: null,
      content: 'root body\n',
    });
    expect(
      rows.find((r) => r.rel_path === 'projects/work/plan.md'),
    ).toMatchObject({
      title: 'plan',
      folder_id: 'projects/work',
      content: '# Plan\n\ndetails\n',
    });
  });

  it('creates folder rows for every note directory and its ancestors', async () => {
    await putFile('projects/work/plan.md', '---\nid: n1\n---\nbody\n');
    await putFile('top.md', '---\nid: n2\n---\nbody\n');

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.folders).toBe(2);
    const folders = folderRows();
    expect(
      folders.map((f) => ({ id: f.id, name: f.name, parent_id: f.parent_id })),
    ).toEqual([
      { id: 'projects', name: 'projects', parent_id: null },
      { id: 'projects/work', name: 'work', parent_id: 'projects' },
    ]);
    for (const folder of folders) {
      expect(folder.created_at).toBe(folder.updated_at);
      expect(folder.created_at).toBeGreaterThan(0);
    }
  });

  it('omits a folder whose notes are all trashed', async () => {
    await putFile(
      'projects/old.md',
      '---\nid: n1\ndeleted: 1728000000000\n---\nbody\n',
    );

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(1);
    expect(summary.folders).toBe(0);
    expect(folderRows()).toEqual([]);
  });

  it('keeps a folder that holds only a .gitkeep marker', async () => {
    await putFile('empty/.gitkeep', '');

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(0);
    expect(summary.folders).toBe(1);
    expect(folderRows()).toEqual([
      {
        id: 'empty',
        name: 'empty',
        parent_id: null,
        created_at: expect.any(Number),
        updated_at: expect.any(Number),
      },
    ]);
  });

  it('adds ancestors for .gitkeep folders and for folders with live notes', async () => {
    await putFile('a/b/.gitkeep', '');
    await putFile('c/d/live.md', '---\nid: n1\n---\nbody\n');
    await putFile(
      'c/d/old.md',
      '---\nid: n2\ndeleted: 1728000000000\n---\nbody\n',
    );

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(2);
    // a, a/b (from the marker) + c, c/d (from the live note).
    expect(summary.folders).toBe(4);
    expect(folderRows().map((folder) => folder.id)).toEqual([
      'a',
      'a/b',
      'c',
      'c/d',
    ]);
  });

  it('indexes tags as tag:<lowercase> ids and links note_tags', async () => {
    await putFile('note.md', '---\nid: n1\ntags: [Work, 企画]\n---\nbody\n');

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.tags).toBe(2);
    expect(summary.noteTags).toBe(2);
    const tags = db.prepare('SELECT id, name FROM tags').all() as unknown as {
      id: string;
      name: string;
    }[];
    expect(tags.find((t) => t.id === 'tag:work')?.name).toBe('Work');
    expect(tags.find((t) => t.id === 'tag:企画')?.name).toBe('企画');
    const links = db
      .prepare('SELECT note_id, tag_id FROM note_tags ORDER BY tag_id')
      .all() as unknown as { note_id: string; tag_id: string }[];
    expect(links).toEqual([
      { note_id: 'n1', tag_id: 'tag:work' },
      { note_id: 'n1', tag_id: 'tag:企画' },
    ]);
  });

  it('keeps one tag row and two note_tags for a shared tag', async () => {
    await putFile('a.md', '---\nid: n1\ntags: [Work]\n---\na\n');
    await putFile('b.md', '---\nid: n2\ntags: [WORK]\n---\nb\n');

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.tags).toBe(1);
    expect(summary.noteTags).toBe(2);
    // First-seen spelling wins (a.md is scanned before b.md).
    expect(
      db.prepare('SELECT id, name FROM tags').all() as unknown as {
        id: string;
        name: string;
      }[],
    ).toEqual([{ id: 'tag:work', name: 'Work' }]);
    expect(
      db
        .prepare('SELECT note_id, tag_id FROM note_tags ORDER BY note_id')
        .all() as unknown as { note_id: string; tag_id: string }[],
    ).toEqual([
      { note_id: 'n1', tag_id: 'tag:work' },
      { note_id: 'n2', tag_id: 'tag:work' },
    ]);
  });

  it('indexes trashed notes with deleted_at set', async () => {
    await putFile(
      'gone.md',
      '---\nid: n1\ndeleted: 1728000000000\n---\nbody\n',
    );

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(1);
    expect(
      db.prepare('SELECT deleted_at FROM notes WHERE id = ?').get('n1'),
    ).toEqual({ deleted_at: 1728000000000 });
  });

  it('skips malformed frontmatter without touching the file', async () => {
    const broken = '---\nnot a valid line\n---\nbody\n';
    await putFile('broken.md', broken);
    await putFile('good.md', '---\nid: good\n---\nfine\n');

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(1);
    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0].relPath).toBe('broken.md');
    expect(summary.skipped[0].reason).toMatch(/malformed/);
    expect(await fs.readFile(path.join(root, 'broken.md'), 'utf-8')).toBe(
      broken,
    );
  });

  it('backfills a missing id once and stays stable on rebuild', async () => {
    await putFile('draft.md', '---\ntags: [ideas]\n---\ndraft body\n');

    const first = await rebuildVaultIndex(db, root);

    expect(first.backfilledIds).toEqual(['draft.md']);
    const read = await readVaultFile(root, 'draft.md');
    expect(read.ok).toBe(true);
    if (!read.ok) throw new Error('expected draft to be readable');
    expect(typeof read.data.id).toBe('string');
    const stored = db
      .prepare('SELECT id FROM notes WHERE rel_path = ?')
      .get('draft.md') as { id: string };
    expect(stored.id).toBe(read.data.id);

    const second = await rebuildVaultIndex(db, root);
    expect(second.backfilledIds).toEqual([]);
    expect(second.notes).toBe(first.notes);
    expect(second.tags).toBe(first.tags);
  });

  it('exposes indexed content through note_fts', async () => {
    await putFile('search.md', '---\nid: n1\n---\nthe quick brown fox\n');
    await rebuildVaultIndex(db, root);

    const hits = db
      .prepare(
        `SELECT n.id FROM note_fts
         JOIN notes n ON n.rowid = note_fts.rowid
         WHERE note_fts MATCH ?`,
      )
      .all('quick') as unknown as { id: string }[];
    expect(hits).toEqual([{ id: 'n1' }]);
  });

  it('is idempotent across two rebuilds', async () => {
    await putFile('a.md', '---\nid: n1\ntags: [x]\n---\na\n');
    await putFile('sub/b.md', '---\nid: n2\ntags: [x, y]\n---\nb\n');

    const first = await rebuildVaultIndex(db, root);
    const firstCounts = tableCounts();
    const second = await rebuildVaultIndex(db, root);

    expect(second).toEqual({ ...first, skipped: [], backfilledIds: [] });
    expect(tableCounts()).toEqual(firstCounts);
    expect(firstCounts).toEqual({
      notes: 2,
      folders: 1,
      tags: 2,
      noteTags: 3,
    });
    // The delete/insert triggers must not leave duplicate FTS entries.
    expect(db.prepare('SELECT COUNT(*) AS n FROM note_fts').get()).toEqual({
      n: 2,
    });
  });

  it('indexes the first file and skips a duplicate id', async () => {
    await putFile('a.md', '---\nid: dup\n---\na\n');
    await putFile('b.md', '---\nid: dup\n---\nb\n');

    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(1);
    expect(summary.skipped).toHaveLength(1);
    expect(summary.skipped[0].relPath).toBe('b.md');
    expect(summary.skipped[0].reason).toMatch(/duplicate/);
    expect(db.prepare('SELECT id, content FROM notes').all()).toEqual([
      { id: 'dup', content: 'a\n' },
    ]);
  });

  it('falls back to the file mtime for missing created/updated', async () => {
    await putFile('plain.md', '---\nid: n1\n---\nbody\n');
    const stat = await fs.stat(path.join(root, 'plain.md'));

    await rebuildVaultIndex(db, root);

    const row = db
      .prepare('SELECT created_at, updated_at FROM notes WHERE id = ?')
      .get('n1') as { created_at: number; updated_at: number };
    expect(row.created_at).toBe(Math.floor(stat.mtimeMs));
    expect(row.updated_at).toBe(Math.floor(stat.mtimeMs));
  });
});
