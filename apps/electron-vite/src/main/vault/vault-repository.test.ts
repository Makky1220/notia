import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { getNote } from '../db/repositories';
import { migrate } from '../db/schema';
import { rebuildVaultIndex } from './vault-index';
import {
  addTagToNote,
  createFolder,
  createNote,
  createTag,
  deleteFolder,
  deleteNote,
  deleteTag,
  ensureTemplatesDir,
  getOrCreateDailyNote,
  listTemplates,
  moveNote,
  purgeAllTrashed,
  purgeNote,
  readTemplate,
  removeTagFromNote,
  renameFolder,
  renameNote,
  renameTag,
  restoreNote,
  saveNoteContent,
  setNoteTags,
  sweepExpiredTrash,
} from './vault-repository';
import {
  readVaultFile,
  writeVaultFile,
  type VaultFileRead,
} from './vault-store';
import {
  readTagRegistry,
  setTagColorInRegistry,
  tagRegistryPath,
} from './tag-meta';

let root: string;
let db: DatabaseSync;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-repo-'));
  db = new DatabaseSync(':memory:');
  migrate(db);
});

afterEach(async () => {
  db.close();
  await fs.rm(root, { recursive: true, force: true });
});

interface IndexNoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  rel_path: string | null;
}

function noteRow(id: string): IndexNoteRow | undefined {
  return db
    .prepare(
      `SELECT id, folder_id, title, content, created_at, updated_at,
              deleted_at, rel_path
       FROM notes WHERE id = ?`,
    )
    .get(id) as unknown as IndexNoteRow | undefined;
}

function relPathOf(id: string): string {
  const relPath = noteRow(id)?.rel_path;
  if (relPath === undefined || relPath === null) {
    throw new Error(`note ${id} has no rel_path`);
  }
  return relPath;
}

interface IndexFolderRow {
  id: string;
  parent_id: string | null;
  name: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

function folderRow(id: string): IndexFolderRow | undefined {
  return db
    .prepare(
      `SELECT id, parent_id, name, created_at, updated_at, deleted_at
       FROM folders WHERE id = ?`,
    )
    .get(id) as unknown as IndexFolderRow | undefined;
}

function folderIds(): string[] {
  return (
    db.prepare('SELECT id FROM folders ORDER BY id').all() as unknown as {
      id: string;
    }[]
  ).map((row) => row.id);
}

async function readNote(rel: string): Promise<VaultFileRead> {
  const read = await readVaultFile(root, rel);
  if (!read.ok) throw new Error(`expected ${rel} to be readable`);
  return read;
}

async function readRaw(rel: string): Promise<string> {
  return fs.readFile(path.join(root, rel), 'utf-8');
}

async function exists(rel: string): Promise<boolean> {
  return fs.stat(path.join(root, rel)).then(
    () => true,
    () => false,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface IndexTagRow {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
}

function tagRow(id: string): IndexTagRow | undefined {
  return db
    .prepare('SELECT id, name, created_at, updated_at FROM tags WHERE id = ?')
    .get(id) as unknown as IndexTagRow | undefined;
}

function tagIds(): string[] {
  return (
    db.prepare('SELECT id FROM tags ORDER BY id').all() as unknown as {
      id: string;
    }[]
  ).map((row) => row.id);
}

function linkedTagIds(noteId: string): string[] {
  return (
    db
      .prepare('SELECT tag_id FROM note_tags WHERE note_id = ? ORDER BY tag_id')
      .all(noteId) as unknown as { tag_id: string }[]
  ).map((row) => row.tag_id);
}

function noteTagIds(noteId: string): string[] {
  return (
    db
      .prepare('SELECT id FROM note_tags WHERE note_id = ? ORDER BY id')
      .all(noteId) as unknown as { id: string }[]
  ).map((row) => row.id);
}

describe('createNote', () => {
  it('writes the frontmatter and body, then indexes the note', async () => {
    const note = await createNote(db, root, {
      title: 'Hello',
      content: 'body\n',
    });

    expect(note).toMatchObject({
      folderId: null,
      title: 'Hello',
      content: 'body\n',
    });
    expect(note.createdAt).toBe(note.updatedAt);
    expect(note.createdAt).toBeGreaterThan(0);

    expect(await readRaw('Hello.md')).toBe(
      `---\nid: ${note.id}\ncreated: ${note.createdAt}\nupdated: ${note.createdAt}\n---\nbody\n`,
    );
    const file = await readNote('Hello.md');
    expect(file.data).toEqual({
      id: note.id,
      created: note.createdAt,
      updated: note.createdAt,
    });
    expect(file.body).toBe('body\n');

    expect(relPathOf(note.id)).toBe('Hello.md');
    expect(noteRow(note.id)).toMatchObject({
      folder_id: null,
      title: 'Hello',
      content: 'body\n',
      deleted_at: null,
    });
    expect(getNote(db, note.id)).toEqual(note);
  });

  it('writes the note into the given folder directory', async () => {
    const note = await createNote(db, root, {
      title: 'plan',
      folderId: 'projects/work',
      content: 'x',
    });

    expect(relPathOf(note.id)).toBe('projects/work/plan.md');
    expect((await readNote('projects/work/plan.md')).body).toBe('x');
    expect(noteRow(note.id)?.folder_id).toBe('projects/work');
    expect(note.folderId).toBe('projects/work');
  });

  it('gives duplicate titles in one folder distinct files', async () => {
    const a = await createNote(db, root, { title: 'Dup', content: 'first' });
    const b = await createNote(db, root, { title: 'Dup', content: 'second' });

    expect(relPathOf(a.id)).toBe('Dup.md');
    expect(relPathOf(b.id)).toBe('Dup (2).md');
    expect((await readNote('Dup.md')).body).toBe('first');
    expect((await readNote('Dup (2).md')).body).toBe('second');
  });
});

describe('saveNoteContent', () => {
  it('rewrites the body and bumps updated, preserving tags and unknown keys', async () => {
    const note = await createNote(db, root, {
      title: 'tagged',
      content: 'old',
    });
    const rel = relPathOf(note.id);
    await writeVaultFile(
      root,
      rel,
      {
        id: note.id,
        tags: ['Work', '企画'],
        created: note.createdAt,
        updated: note.updatedAt,
        aliases: 'a, b',
      },
      'old',
    );

    await sleep(2);
    const saved = await saveNoteContent(db, root, note.id, 'new body');

    expect(saved).not.toBeNull();
    const file = await readNote(rel);
    expect(file.data.tags).toEqual(['Work', '企画']);
    expect(file.data.aliases).toBe('a, b');
    expect(file.data.created).toBe(note.createdAt);
    expect(file.data.updated).toBe(saved?.updatedAt);
    expect(file.data.updated).toBeGreaterThan(note.updatedAt);
    expect(file.body).toBe('new body');
    expect(noteRow(note.id)?.content).toBe('new body');
    expect(noteRow(note.id)?.updated_at).toBe(saved?.updatedAt);
    expect(getNote(db, note.id)?.content).toBe('new body');
  });

  it('returns null for an unknown id and creates no file', async () => {
    expect(await saveNoteContent(db, root, 'missing', 'x')).toBeNull();
    expect(await fs.readdir(root)).toEqual([]);
  });

  it('returns null for a trashed note', async () => {
    const note = await createNote(db, root, { title: 'gone' });
    await deleteNote(db, root, note.id);

    expect(await saveNoteContent(db, root, note.id, 'x')).toBeNull();
  });
});

describe('renameNote', () => {
  it('moves the file and updates title/rel_path, leaving the old path gone', async () => {
    const note = await createNote(db, root, { title: 'old', content: 'body' });

    const renamed = await renameNote(db, root, note.id, 'new');

    expect(renamed).toMatchObject({ title: 'new', content: 'body' });
    expect(await exists('old.md')).toBe(false);
    expect((await readNote('new.md')).body).toBe('body');
    expect(relPathOf(note.id)).toBe('new.md');
    expect(noteRow(note.id)?.title).toBe('new');
  });

  it('keeps the parent directory when renaming a nested note', async () => {
    const note = await createNote(db, root, {
      title: 'plan',
      folderId: 'projects/work',
    });

    await renameNote(db, root, note.id, 'roadmap');

    expect(relPathOf(note.id)).toBe('projects/work/roadmap.md');
    expect(getNote(db, note.id)?.folderId).toBe('projects/work');
  });

  it('suffixes the filename when the target title collides', async () => {
    const a = await createNote(db, root, { title: 'a' });
    const b = await createNote(db, root, { title: 'b' });

    const renamed = await renameNote(db, root, b.id, 'a');

    expect(renamed?.title).toBe('a');
    expect(relPathOf(b.id)).toBe('a (2).md');
    expect(relPathOf(a.id)).toBe('a.md');
    expect(await exists('b.md')).toBe(false);
  });

  it('returns null for an unknown id', async () => {
    expect(await renameNote(db, root, 'missing', 'x')).toBeNull();
  });
});

describe('moveNote', () => {
  it('moves the file into the target folder and updates the index', async () => {
    const folder = await createFolder(db, root, { name: 'projects' });
    const note = await createNote(db, root, { title: 'plan', content: 'body' });

    const moved = await moveNote(db, root, note.id, folder.id);

    expect(moved).toMatchObject({
      folderId: folder.id,
      title: 'plan',
      content: 'body',
    });
    expect(await exists('plan.md')).toBe(false);
    expect((await readNote(`${folder.id}/plan.md`)).body).toBe('body');
    expect(relPathOf(note.id)).toBe(`${folder.id}/plan.md`);
    expect(getNote(db, note.id)?.folderId).toBe(folder.id);
  });

  it('moves a nested note between folders and back to the root', async () => {
    const source = await createFolder(db, root, { name: 'source' });
    const target = await createFolder(db, root, { name: 'target' });
    const note = await createNote(db, root, {
      title: 'plan',
      folderId: source.id,
    });

    await moveNote(db, root, note.id, target.id);
    expect(relPathOf(note.id)).toBe(`${target.id}/plan.md`);
    expect(await exists(`${source.id}/plan.md`)).toBe(false);

    await moveNote(db, root, note.id, null);
    expect(relPathOf(note.id)).toBe('plan.md');
    expect(getNote(db, note.id)?.folderId).toBeNull();
    expect(await exists(`${target.id}/plan.md`)).toBe(false);
  });

  it('suffixes the filename when the target folder already has the title', async () => {
    const folder = await createFolder(db, root, { name: 'dest' });
    const existing = await createNote(db, root, {
      title: 'a',
      folderId: folder.id,
    });
    const moving = await createNote(db, root, { title: 'a' });

    const moved = await moveNote(db, root, moving.id, folder.id);

    expect(moved?.title).toBe('a');
    expect(relPathOf(moving.id)).toBe(`${folder.id}/a (2).md`);
    expect(relPathOf(existing.id)).toBe(`${folder.id}/a.md`);
  });

  it('returns null for an unknown note or target folder', async () => {
    const note = await createNote(db, root, { title: 'a' });

    expect(await moveNote(db, root, 'missing', null)).toBeNull();
    expect(await moveNote(db, root, note.id, 'missing')).toBeNull();
    expect(relPathOf(note.id)).toBe('a.md');
  });

  it('returns the note unchanged when already in the target folder', async () => {
    const folder = await createFolder(db, root, { name: 'same' });
    const note = await createNote(db, root, {
      title: 'a',
      folderId: folder.id,
    });

    const moved = await moveNote(db, root, note.id, folder.id);

    expect(moved?.id).toBe(note.id);
    expect(relPathOf(note.id)).toBe(`${folder.id}/a.md`);
  });

  it('returns null for a trashed note', async () => {
    const folder = await createFolder(db, root, { name: 'dest' });
    const note = await createNote(db, root, { title: 'gone' });
    await deleteNote(db, root, note.id);

    expect(await moveNote(db, root, note.id, folder.id)).toBeNull();
    expect(await exists('gone.md')).toBe(true);
  });
});

describe('deleteNote / restoreNote', () => {
  it('stamps frontmatter and index but leaves the file on disk', async () => {
    const note = await createNote(db, root, { title: 'gone', content: 'body' });

    await deleteNote(db, root, note.id);

    const file = await readNote('gone.md');
    expect(typeof file.data.deleted).toBe('number');
    expect(file.data.updated).toBe(file.data.deleted);
    expect(file.body).toBe('body');
    expect(noteRow(note.id)?.deleted_at).toBe(file.data.deleted);
    expect(getNote(db, note.id)).toBeNull();
    expect(await exists('gone.md')).toBe(true);
  });

  it('restores a trashed note by removing the marker from file and index', async () => {
    const note = await createNote(db, root, { title: 'back', content: 'body' });
    await deleteNote(db, root, note.id);

    const restored = await restoreNote(db, root, note.id);

    expect(restored).not.toBeNull();
    const file = await readNote('back.md');
    expect(file.data.deleted).toBeUndefined();
    expect(noteRow(note.id)?.deleted_at).toBeNull();
    expect(getNote(db, note.id)?.content).toBe('body');
  });

  it('returns null when restoring a note that is not trashed', async () => {
    const note = await createNote(db, root, { title: 'live' });

    expect(await restoreNote(db, root, note.id)).toBeNull();
  });
});

describe('purgeNote', () => {
  it('deletes the file, the notes row and its note_tags rows', async () => {
    const note = await createNote(db, root, { title: 'dead', content: 'body' });
    db.prepare(
      'INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, 1, 1)',
    ).run('t1', 'x');
    db.prepare(
      `INSERT INTO note_tags (id, note_id, tag_id, created_at, updated_at)
       VALUES (?, ?, ?, 1, 1)`,
    ).run(`${note.id}:t1`, note.id, 't1');
    await deleteNote(db, root, note.id);

    expect(await purgeNote(db, root, note.id)).toBe(true);

    expect(await exists('dead.md')).toBe(false);
    expect(noteRow(note.id)).toBeUndefined();
    expect(
      db
        .prepare('SELECT COUNT(*) AS n FROM note_tags WHERE note_id = ?')
        .get(note.id),
    ).toEqual({ n: 0 });
  });

  it('returns false and keeps the file for a live note', async () => {
    const note = await createNote(db, root, { title: 'live' });

    expect(await purgeNote(db, root, note.id)).toBe(false);
    expect(await exists('live.md')).toBe(true);
  });
});

describe('trash maintenance', () => {
  it('purges every trashed note and leaves live ones untouched', async () => {
    const a = await createNote(db, root, { title: 'a' });
    const b = await createNote(db, root, { title: 'b' });
    const live = await createNote(db, root, { title: 'live' });
    await deleteNote(db, root, a.id);
    await deleteNote(db, root, b.id);

    expect(await purgeAllTrashed(db, root)).toBe(2);

    expect(noteRow(a.id)).toBeUndefined();
    expect(noteRow(b.id)).toBeUndefined();
    expect(noteRow(live.id)).toBeDefined();
    expect(await exists('a.md')).toBe(false);
    expect(await exists('live.md')).toBe(true);
  });

  it('sweeps only trashed notes older than the retention window', async () => {
    const old = await createNote(db, root, { title: 'old' });
    const recent = await createNote(db, root, { title: 'recent' });
    await deleteNote(db, root, old.id);
    await deleteNote(db, root, recent.id);

    const oldDeleted = 1000;
    const file = await readNote('old.md');
    await writeVaultFile(
      root,
      'old.md',
      { ...file.data, deleted: oldDeleted, updated: oldDeleted },
      file.body,
    );
    db.prepare('UPDATE notes SET deleted_at = ? WHERE id = ?').run(
      oldDeleted,
      old.id,
    );

    expect(await sweepExpiredTrash(db, root, 30)).toBe(1);
    expect(noteRow(old.id)).toBeUndefined();
    expect(noteRow(recent.id)).toBeDefined();
    expect(await exists('recent.md')).toBe(true);
  });

  it('falls back to the default retention for a non-positive value', async () => {
    const note = await createNote(db, root, { title: 'fresh' });
    await deleteNote(db, root, note.id);

    expect(await sweepExpiredTrash(db, root, 0)).toBe(0);
    expect(noteRow(note.id)).toBeDefined();
  });
});

describe('search indexing', () => {
  function ftsHits(term: string): number {
    const row = db
      .prepare('SELECT COUNT(*) AS n FROM note_fts WHERE note_fts MATCH ?')
      .get(term) as unknown as { n: number };
    return row.n;
  }

  it('tracks content through save and removes it on purge', async () => {
    const note = await createNote(db, root, {
      title: 'fts',
      content: 'the zzzebra appears',
    });
    expect(ftsHits('zebra')).toBe(1);

    await saveNoteContent(db, root, note.id, 'a unicorn instead');
    expect(ftsHits('zebra')).toBe(0);
    expect(ftsHits('unicorn')).toBe(1);

    await deleteNote(db, root, note.id);
    await purgeNote(db, root, note.id);
    expect(ftsHits('unicorn')).toBe(0);
  });
});

describe('vault as source of truth', () => {
  it('reproduces ids, titles, bodies and tags from the vault after mutations', async () => {
    const first = await createNote(db, root, {
      title: 'first',
      content: 'one',
    });
    const folder = await createNote(db, root, {
      title: 'plan',
      folderId: 'projects',
      content: 'two',
    });
    const trash = await createNote(db, root, {
      title: 'trash',
      content: 'three',
    });
    const purged = await createNote(db, root, {
      title: 'purged',
      content: 'four',
    });

    const firstRel = relPathOf(first.id);
    const firstFile = await readNote(firstRel);
    await writeVaultFile(
      root,
      firstRel,
      { ...firstFile.data, tags: ['Work', '企画'] },
      firstFile.body,
    );

    await saveNoteContent(db, root, folder.id, 'two-updated');
    await renameNote(db, root, folder.id, 'plan-renamed');
    await deleteNote(db, root, trash.id);
    await deleteNote(db, root, purged.id);
    await purgeNote(db, root, purged.id);

    // Wipe the derived index entirely and rebuild it from the files alone.
    db.exec(
      'DELETE FROM note_tags; DELETE FROM tags; DELETE FROM notes; DELETE FROM folders;',
    );
    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(3);
    expect(summary.backfilledIds).toEqual([]);

    const rows = db
      .prepare(
        'SELECT id, title, content, deleted_at FROM notes ORDER BY title',
      )
      .all() as unknown as {
      id: string;
      title: string;
      content: string;
      deleted_at: number | null;
    }[];
    expect(rows).toEqual([
      { id: first.id, title: 'first', content: 'one', deleted_at: null },
      {
        id: folder.id,
        title: 'plan-renamed',
        content: 'two-updated',
        deleted_at: null,
      },
      {
        id: trash.id,
        title: 'trash',
        content: 'three',
        deleted_at: expect.any(Number),
      },
    ]);

    const tags = db
      .prepare(
        `SELECT t.name AS name
         FROM tags t
         JOIN note_tags nt ON nt.tag_id = t.id
         WHERE nt.note_id = ?`,
      )
      .all(first.id) as unknown as { name: string }[];
    expect(tags.map((tag) => tag.name).sort()).toEqual(['Work', '企画']);
  });
});

describe('createFolder', () => {
  it('creates the directory, a .gitkeep marker and a path-id index row', async () => {
    const folder = await createFolder(db, root, { name: 'Projects' });

    expect(folder).toMatchObject({
      id: 'Projects',
      parentId: null,
      name: 'Projects',
    });
    expect(folder.createdAt).toBe(folder.updatedAt);
    expect(await exists('Projects')).toBe(true);
    expect(await exists('Projects/.gitkeep')).toBe(true);
    expect(
      await fs.readFile(path.join(root, 'Projects/.gitkeep'), 'utf-8'),
    ).toBe('');
    expect(folderRow('Projects')).toMatchObject({
      id: 'Projects',
      name: 'Projects',
      parent_id: null,
      deleted_at: null,
    });
  });

  it('nests a folder under a parent path id', async () => {
    const parent = await createFolder(db, root, { name: 'projects' });
    const child = await createFolder(db, root, {
      name: 'work',
      parentId: parent.id,
    });

    expect(child.id).toBe('projects/work');
    expect(child.parentId).toBe('projects');
    expect(child.name).toBe('work');
    expect(await exists('projects/work/.gitkeep')).toBe(true);
  });

  it('disambiguates a duplicate name with a numeric suffix', async () => {
    const first = await createFolder(db, root, { name: 'Dup' });
    const second = await createFolder(db, root, { name: 'Dup' });
    const third = await createFolder(db, root, { name: 'Dup' });

    expect(first.id).toBe('Dup');
    expect(second.id).toBe('Dup (2)');
    expect(third.id).toBe('Dup (3)');
    expect(await exists('Dup (2)/.gitkeep')).toBe(true);
  });
});

describe('renameFolder', () => {
  it('moves the directory and rewrites descendant folders and notes', async () => {
    const parent = await createFolder(db, root, { name: 'projects' });
    const child = await createFolder(db, root, {
      name: 'work',
      parentId: parent.id,
    });
    const note = await createNote(db, root, {
      title: 'plan',
      folderId: child.id,
      content: 'body',
    });

    const renamed = await renameFolder(db, root, child.id, 'roadmap');

    expect(renamed).toMatchObject({
      id: 'projects/roadmap',
      parentId: 'projects',
      name: 'roadmap',
    });
    expect(await exists('projects/work')).toBe(false);
    expect(await exists('projects/roadmap/.gitkeep')).toBe(true);
    expect((await readNote('projects/roadmap/plan.md')).body).toBe('body');
    expect(relPathOf(note.id)).toBe('projects/roadmap/plan.md');
    expect(noteRow(note.id)?.folder_id).toBe('projects/roadmap');
    expect(folderRow('projects/work')).toBeUndefined();
    expect(folderRow('projects/roadmap')?.name).toBe('roadmap');
  });

  it('rewrites deeper descendant folders and notes in one pass', async () => {
    const top = await createFolder(db, root, { name: 'a' });
    const mid = await createFolder(db, root, { name: 'b', parentId: top.id });
    const leaf = await createFolder(db, root, { name: 'c', parentId: mid.id });
    const note = await createNote(db, root, {
      title: 'n',
      folderId: leaf.id,
    });

    const renamed = await renameFolder(db, root, mid.id, 'bee');

    expect(renamed?.id).toBe('a/bee');
    expect(folderIds()).toEqual(['a', 'a/bee', 'a/bee/c']);
    expect(folderRow('a/bee/c')?.parent_id).toBe('a/bee');
    expect(relPathOf(note.id)).toBe('a/bee/c/n.md');
    expect(noteRow(note.id)?.folder_id).toBe('a/bee/c');
  });

  it('returns null for an unknown folder', async () => {
    expect(await renameFolder(db, root, 'missing', 'x')).toBeNull();
  });
});

describe('deleteFolder', () => {
  it('trashes descendant notes on disk and removes their folder rows', async () => {
    const top = await createFolder(db, root, { name: 'top' });
    const child = await createFolder(db, root, {
      name: 'child',
      parentId: top.id,
    });
    const inTop = await createNote(db, root, {
      title: 'a',
      folderId: top.id,
      content: 'A',
    });
    const inChild = await createNote(db, root, {
      title: 'b',
      folderId: child.id,
      content: 'B',
    });
    const outside = await createNote(db, root, { title: 'keep', content: 'K' });

    const deleted = await deleteFolder(db, root, top.id);

    expect([...deleted].sort()).toEqual([inTop.id, inChild.id].sort());
    // The `.md` files stay on disk as trash, with the marker in frontmatter.
    expect(await exists('top/a.md')).toBe(true);
    expect(await exists('top/child/b.md')).toBe(true);
    const fileA = await readNote('top/a.md');
    expect(typeof fileA.data.deleted).toBe('number');
    expect(fileA.data.updated).toBe(fileA.data.deleted);
    expect(fileA.body).toBe('A');
    const fileB = await readNote('top/child/b.md');
    expect(typeof fileB.data.deleted).toBe('number');
    // Index rows are trashed; the folder rows are gone.
    expect(noteRow(inTop.id)?.deleted_at).toBe(fileA.data.deleted);
    expect(noteRow(inChild.id)?.deleted_at).toBe(fileB.data.deleted);
    expect(getNote(db, inTop.id)).toBeNull();
    expect(folderRow(top.id)).toBeUndefined();
    expect(folderRow(child.id)).toBeUndefined();
    // The marker is removed so a rescan will not resurrect the folder.
    expect(await exists('top/.gitkeep')).toBe(false);
    expect(await exists('top/child/.gitkeep')).toBe(false);
    // A note outside the folder is untouched.
    expect(getNote(db, outside.id)?.content).toBe('K');
  });

  it('returns an empty list for an unknown folder', async () => {
    expect(await deleteFolder(db, root, 'missing')).toEqual([]);
  });
});

describe('folder lifecycle survives a rescan', () => {
  it('keeps an empty created folder because of its .gitkeep', async () => {
    await createFolder(db, root, { name: 'empty' });

    db.exec(
      'DELETE FROM note_tags; DELETE FROM tags; DELETE FROM notes; DELETE FROM folders;',
    );
    const summary = await rebuildVaultIndex(db, root);

    expect(summary.folders).toBe(1);
    expect(folderIds()).toEqual(['empty']);
  });

  it('does not resurrect a deleted folder but keeps its trashed notes indexed', async () => {
    const folder = await createFolder(db, root, { name: 'gone' });
    const note = await createNote(db, root, {
      title: 'n',
      folderId: folder.id,
      content: 'body',
    });

    await deleteFolder(db, root, folder.id);
    db.exec(
      'DELETE FROM note_tags; DELETE FROM tags; DELETE FROM notes; DELETE FROM folders;',
    );
    const summary = await rebuildVaultIndex(db, root);

    expect(summary.folders).toBe(0);
    expect(folderIds()).toEqual([]);
    const row = noteRow(note.id);
    expect(row?.deleted_at).not.toBeNull();
    expect(row?.folder_id).toBe('gone');
  });
});

describe('setNoteTags', () => {
  it('writes frontmatter tags and rebuilds the note_tags index', async () => {
    const note = await createNote(db, root, {
      title: 'tagged',
      content: 'body',
    });

    const tags = await setNoteTags(db, root, note.id, ['tag:Work', 'Personal']);

    // Same ordering/shape as repositories.setNoteTags (name COLLATE NOCASE).
    expect(tags.map((tag) => tag.name)).toEqual(['Personal', 'Work']);

    const file = await readNote('tagged.md');
    expect(file.data.tags).toEqual(['Work', 'Personal']);
    expect(file.body).toBe('body');
    expect(tagIds()).toEqual(['tag:personal', 'tag:work']);
    expect(tagRow('tag:work')?.name).toBe('Work');
    expect(linkedTagIds(note.id)).toEqual(['tag:personal', 'tag:work']);
    expect(noteTagIds(note.id)).toEqual([
      `${note.id}:tag:personal`,
      `${note.id}:tag:work`,
    ]);
  });

  it('returns [] for an unknown note and creates no tag rows', async () => {
    expect(await setNoteTags(db, root, 'missing', ['x'])).toEqual([]);
    expect(tagIds()).toEqual([]);
  });

  it('replacing tags removes the old links and orphan tag rows', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['alpha', 'beta']);

    await setNoteTags(db, root, note.id, ['gamma']);

    expect((await readNote('n.md')).data.tags).toEqual(['gamma']);
    expect(tagIds()).toEqual(['tag:gamma']);
    expect(linkedTagIds(note.id)).toEqual(['tag:gamma']);
  });

  it('keeps a tag that another note still links', async () => {
    const a = await createNote(db, root, { title: 'a' });
    const b = await createNote(db, root, { title: 'b' });
    await setNoteTags(db, root, a.id, ['shared']);
    await setNoteTags(db, root, b.id, ['shared']);

    await setNoteTags(db, root, a.id, []);

    expect(tagRow('tag:shared')).toBeDefined();
    expect(linkedTagIds(b.id)).toEqual(['tag:shared']);
    expect(linkedTagIds(a.id)).toEqual([]);
    expect((await readNote('a.md')).data.tags).toEqual([]);
  });

  it("reuses an existing tag row's stored spelling", async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['Work']);

    await setNoteTags(db, root, note.id, ['work']);

    expect((await readNote('n.md')).data.tags).toEqual(['Work']);
    expect(tagRow('tag:work')?.name).toBe('Work');
  });
});

describe('createTag', () => {
  it('returns the existing tag for a case-insensitive duplicate', async () => {
    const first = await createTag(db, root, 'Work');
    const second = await createTag(db, root, 'work');

    expect(first.id).toBe('tag:work');
    expect(second).toEqual(first);
    expect(tagIds()).toEqual(['tag:work']);
  });

  it('prunes an unattached tag when another note is tagged', async () => {
    const attached = await createTag(db, root, 'kept');
    await createTag(db, root, 'solo');
    expect(tagRow('tag:kept')).toBeDefined();
    expect(tagRow('tag:solo')).toBeDefined();

    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, [attached.id]);
    // Only tags carried by a note survive a tag edit.
    expect(tagRow('tag:kept')).toBeDefined();
    expect(tagRow('tag:solo')).toBeUndefined();
    expect((await readTagRegistry(root)).tags.map((tag) => tag.id)).toEqual([
      'tag:kept',
    ]);

    db.exec(
      'DELETE FROM note_tags; DELETE FROM tags; DELETE FROM notes; DELETE FROM folders;',
    );
    await rebuildVaultIndex(db, root);

    expect(tagRow('tag:kept')).toBeDefined();
    expect(tagRow('tag:solo')).toBeUndefined();
    expect((await readTagRegistry(root)).tags.map((tag) => tag.id)).toEqual([
      'tag:kept',
    ]);
  });

  it('rejects an empty name', async () => {
    await expect(createTag(db, root, '   ')).rejects.toThrow();
  });
});

describe('addTagToNote', () => {
  it('creates and attaches a new tag in one operation', async () => {
    const note = await createNote(db, root, { title: 'n' });

    const result = await addTagToNote(db, root, note.id, 'Idea');

    expect(result.added).toBe(true);
    expect(result.tags.map((tag) => tag.name)).toEqual(['Idea']);
    expect((await readNote('n.md')).data.tags).toEqual(['Idea']);
    expect(tagRow('tag:idea')?.name).toBe('Idea');
    expect(linkedTagIds(note.id)).toEqual(['tag:idea']);
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:idea', name: 'Idea', color: null },
    ]);
  });

  it('reuses an existing spelling and keeps registry colour', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await createTag(db, root, 'Work');
    await setTagColorInRegistry(root, 'tag:work', 'Work', 'blue');

    const result = await addTagToNote(db, root, note.id, 'work');

    expect(result.added).toBe(true);
    expect(result.tags.map((tag) => tag.name)).toEqual(['Work']);
    expect((await readNote('n.md')).data.tags).toEqual(['Work']);
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:work', name: 'Work', color: 'blue' },
    ]);
  });

  it('reports an already-attached tag without rewriting the note', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await addTagToNote(db, root, note.id, 'Idea');
    const before = await fs.stat(path.join(root, 'n.md'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    const result = await addTagToNote(db, root, note.id, 'idea');

    expect(result.added).toBe(false);
    expect(result.tags.map((tag) => tag.name)).toEqual(['Idea']);
    expect((await readNote('n.md')).data.tags).toEqual(['Idea']);
    expect((await fs.stat(path.join(root, 'n.md'))).mtimeMs).toBe(
      before.mtimeMs,
    );
  });

  it('serializes rapid additions so none overwrite another', async () => {
    const note = await createNote(db, root, { title: 'n' });

    await Promise.all([
      addTagToNote(db, root, note.id, 'one'),
      addTagToNote(db, root, note.id, 'two'),
      addTagToNote(db, root, note.id, 'three'),
    ]);

    expect((await readNote('n.md')).data.tags).toEqual(['one', 'two', 'three']);
    expect(tagIds()).toEqual(['tag:one', 'tag:three', 'tag:two']);
  });

  it('returns no tags and creates no tag for missing notes or unreadable files', async () => {
    expect(await addTagToNote(db, root, 'missing', 'x')).toEqual({
      tags: [],
      added: false,
    });
    expect(tagIds()).toEqual([]);

    const note = await createNote(db, root, { title: 'broken' });
    await fs.writeFile(
      path.join(root, 'broken.md'),
      '---\nnot valid\n---\nbody\n',
      'utf-8',
    );
    expect(await addTagToNote(db, root, note.id, 'x')).toEqual({
      tags: [],
      added: false,
    });

    expect(tagIds()).toEqual([]);
    expect((await readTagRegistry(root)).tags).toEqual([]);
  });

  it('rejects an empty name', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await expect(addTagToNote(db, root, note.id, '   ')).rejects.toThrow();
  });
});

describe('removeTagFromNote', () => {
  it('removes only the requested tag and prunes it when unused', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['Alpha', 'Beta']);

    const tags = await removeTagFromNote(db, root, note.id, 'tag:beta');

    expect(tags.map((tag) => tag.name)).toEqual(['Alpha']);
    expect((await readNote('n.md')).data.tags).toEqual(['Alpha']);
    expect(tagIds()).toEqual(['tag:alpha']);
    expect(linkedTagIds(note.id)).toEqual(['tag:alpha']);
    expect((await readTagRegistry(root)).tags.map((tag) => tag.id)).toEqual([
      'tag:alpha',
    ]);
  });

  it('does not lose an addition that was queued just before the removal', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['old']);

    const adding = addTagToNote(db, root, note.id, 'New');
    const removing = removeTagFromNote(db, root, note.id, 'tag:old');
    const [addResult, afterRemove] = await Promise.all([adding, removing]);

    expect(addResult.added).toBe(true);
    expect(afterRemove.map((tag) => tag.name)).toEqual(['New']);
    expect((await readNote('n.md')).data.tags).toEqual(['New']);
    expect(tagIds()).toEqual(['tag:new']);
    expect(linkedTagIds(note.id)).toEqual(['tag:new']);
  });

  it('returns current tags unchanged when the tag is not attached', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['Alpha']);
    const before = await fs.stat(path.join(root, 'n.md'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    const tags = await removeTagFromNote(db, root, note.id, 'tag:missing');

    expect(tags.map((tag) => tag.name)).toEqual(['Alpha']);
    expect((await fs.stat(path.join(root, 'n.md'))).mtimeMs).toBe(
      before.mtimeMs,
    );
  });

  it('returns [] for missing notes or unreadable files', async () => {
    expect(await removeTagFromNote(db, root, 'missing', 'tag:x')).toEqual([]);

    const note = await createNote(db, root, { title: 'broken' });
    await fs.writeFile(
      path.join(root, 'broken.md'),
      '---\nnot valid\n---\nbody\n',
      'utf-8',
    );
    expect(await removeTagFromNote(db, root, note.id, 'tag:x')).toEqual([]);
  });
});

describe('renameTag', () => {
  it('rewrites every linked note and re-points the index', async () => {
    const a = await createNote(db, root, { title: 'a', content: 'A' });
    const b = await createNote(db, root, { title: 'b', content: 'B' });
    await setNoteTags(db, root, a.id, ['old']);
    await setNoteTags(db, root, b.id, ['old']);

    const renamed = await renameTag(db, root, 'tag:old', 'New');

    expect(renamed).toMatchObject({ id: 'tag:new', name: 'New' });
    expect((await readNote('a.md')).data.tags).toEqual(['New']);
    expect((await readNote('b.md')).data.tags).toEqual(['New']);
    expect((await readNote('a.md')).body).toBe('A');
    expect(tagRow('tag:old')).toBeUndefined();
    expect(tagRow('tag:new')?.name).toBe('New');
    expect(linkedTagIds(a.id)).toEqual(['tag:new']);
    expect(noteTagIds(b.id)).toEqual([`${b.id}:tag:new`]);
  });

  it('returns null for a missing tag', async () => {
    expect(await renameTag(db, root, 'tag:missing', 'x')).toBeNull();
  });

  it('merges into an existing tag when the new name collides', async () => {
    const n1 = await createNote(db, root, { title: 'n1' });
    const n2 = await createNote(db, root, { title: 'n2' });
    await setNoteTags(db, root, n1.id, ['keep']);
    await setNoteTags(db, root, n2.id, ['dup']);

    const merged = await renameTag(db, root, 'tag:dup', 'Keep');

    // The existing row's stored spelling wins so a rescan stays stable.
    expect(merged).toMatchObject({ id: 'tag:keep', name: 'keep' });
    expect((await readNote('n2.md')).data.tags).toEqual(['Keep']);
    expect(tagRow('tag:dup')).toBeUndefined();
    expect(linkedTagIds(n1.id)).toEqual(['tag:keep']);
    expect(linkedTagIds(n2.id)).toEqual(['tag:keep']);
    expect(db.prepare('SELECT COUNT(*) AS n FROM tags').get()).toEqual({
      n: 1,
    });
  });

  it('merges two tags on one note without duplicating links', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['one', 'two']);

    const merged = await renameTag(db, root, 'tag:two', 'One');

    expect(merged).toMatchObject({ id: 'tag:one', name: 'one' });
    expect((await readNote('n.md')).data.tags).toEqual(['one']);
    expect(linkedTagIds(note.id)).toEqual(['tag:one']);
    expect(noteTagIds(note.id)).toEqual([`${note.id}:tag:one`]);
  });
});

describe('deleteTag', () => {
  it('strips the name from every linked note and removes its rows', async () => {
    const a = await createNote(db, root, { title: 'a' });
    const b = await createNote(db, root, { title: 'b' });
    await setNoteTags(db, root, a.id, ['one', 'two']);
    await setNoteTags(db, root, b.id, ['two']);

    await deleteTag(db, root, 'tag:two');

    expect((await readNote('a.md')).data.tags).toEqual(['one']);
    expect((await readNote('b.md')).data.tags).toEqual([]);
    expect(tagIds()).toEqual(['tag:one']);
    expect(linkedTagIds(a.id)).toEqual(['tag:one']);
    expect(linkedTagIds(b.id)).toEqual([]);
  });

  it('is a no-op for a missing tag', async () => {
    await expect(deleteTag(db, root, 'tag:missing')).resolves.toBeUndefined();
    expect(tagIds()).toEqual([]);
  });
});

describe('tag registry integration', () => {
  it('keeps registry metadata across a rebuild and restores it on add', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['Idea']);
    await setTagColorInRegistry(root, 'tag:idea', 'Idea', 'violet');

    // External edit temporarily removes the tag from the note.
    const rel = relPathOf(note.id);
    const before = await readNote(rel);
    await writeVaultFile(root, rel, { ...before.data, tags: [] }, before.body);
    await rebuildVaultIndex(db, root);

    expect(tagRow('tag:idea')).toBeUndefined();
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:idea', name: 'Idea', color: 'violet' },
    ]);

    // Adding the tag back keeps the stored name and colour.
    const result = await addTagToNote(db, root, note.id, 'idea');
    expect(result.added).toBe(true);
    expect(result.tags.map((tag) => tag.name)).toEqual(['Idea']);
    expect(tagRow('tag:idea')?.name).toBe('Idea');
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:idea', name: 'Idea', color: 'violet' },
    ]);
  });

  it('registers tags assigned to a note', async () => {
    const note = await createNote(db, root, { title: 'n' });
    await setNoteTags(db, root, note.id, ['alpha', 'beta']);

    expect((await readTagRegistry(root)).tags.map((tag) => tag.id)).toEqual([
      'tag:alpha',
      'tag:beta',
    ]);

    // Removing the last link deletes the now-unused tag everywhere.
    await setNoteTags(db, root, note.id, []);
    expect((await readTagRegistry(root)).tags).toEqual([]);
    expect(tagIds()).toEqual([]);
  });

  it('keeps tags still used elsewhere and prunes only the orphaned one', async () => {
    const a = await createNote(db, root, { title: 'a' });
    const b = await createNote(db, root, { title: 'b' });
    await setNoteTags(db, root, a.id, ['shared', 'solo']);
    await setNoteTags(db, root, b.id, ['shared']);
    await setTagColorInRegistry(root, 'tag:shared', 'shared', 'blue');

    await setNoteTags(db, root, a.id, []);

    expect(tagIds()).toEqual(['tag:shared']);
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:shared', name: 'shared', color: 'blue' },
    ]);
  });

  it('prunes a tag whose last note is purged from trash', async () => {
    const gone = await createNote(db, root, { title: 'gone' });
    const kept = await createNote(db, root, { title: 'kept' });
    await setNoteTags(db, root, gone.id, ['orphan', 'shared']);
    await setNoteTags(db, root, kept.id, ['shared']);

    await deleteNote(db, root, gone.id);
    await purgeNote(db, root, gone.id);

    expect(tagIds()).toEqual(['tag:shared']);
    expect((await readTagRegistry(root)).tags.map((tag) => tag.id)).toEqual([
      'tag:shared',
    ]);
  });

  it('moves colour on rename and keeps the survivor on merge', async () => {
    await createTag(db, root, 'old');
    await setTagColorInRegistry(root, 'tag:old', 'old', 'green');

    await renameTag(db, root, 'tag:old', 'new');
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:new', name: 'new', color: 'green' },
    ]);

    await createTag(db, root, 'keep');
    await setTagColorInRegistry(root, 'tag:keep', 'keep', 'blue');
    await renameTag(db, root, 'tag:new', 'keep');

    const registry = await readTagRegistry(root);
    expect(registry.tags).toEqual([
      { id: 'tag:keep', name: 'keep', color: 'blue' },
    ]);
  });

  it('renames and deletes a 0-note registry-only tag', async () => {
    await createTag(db, root, 'solo');
    // Simulate the tag disappearing from the DB (e.g. an external edit).
    db.prepare('DELETE FROM tags WHERE id = ?').run('tag:solo');

    const renamed = await renameTag(db, root, 'tag:solo', 'solo-renamed');
    expect(renamed).toMatchObject({ id: 'tag:solo-renamed' });
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:solo-renamed', name: 'solo-renamed', color: null },
    ]);

    await deleteTag(db, root, 'tag:solo-renamed');
    expect((await readTagRegistry(root)).tags).toEqual([]);
  });

  it('deletes the registry entry with the tag', async () => {
    await createTag(db, root, 'gone');
    expect(await fs.readFile(tagRegistryPath(root), 'utf-8')).toContain(
      'tag:gone',
    );

    await deleteTag(db, root, 'tag:gone');
    expect((await readTagRegistry(root)).tags).toEqual([]);
  });
});

describe('getOrCreateDailyNote', () => {
  it('creates the daily folder, marker and note, and is idempotent', async () => {
    const first = await getOrCreateDailyNote(db, root, '2026-10-09');

    expect(first.title).toBe('2026-10-09');
    expect(relPathOf(first.id)).toBe('daily/2026-10-09.md');
    expect(folderRow('daily')).toMatchObject({
      name: 'daily',
      parent_id: null,
    });
    expect(await exists('daily/.gitkeep')).toBe(true);
    expect((await readNote('daily/2026-10-09.md')).body).toBe('');

    const second = await getOrCreateDailyNote(db, root, '2026-10-09');

    expect(second.id).toBe(first.id);
    expect(
      db
        .prepare('SELECT COUNT(*) AS n FROM notes WHERE rel_path = ?')
        .get('daily/2026-10-09.md'),
    ).toEqual({ n: 1 });
  });
});

describe('tags and daily notes survive a rescan', () => {
  it('reproduces tags, links and the daily note from the vault alone', async () => {
    const note = await createNote(db, root, {
      title: 'truth',
      content: 'body',
    });
    await setNoteTags(db, root, note.id, ['Alpha', 'beta']);
    const daily = await getOrCreateDailyNote(db, root, '2026-10-09');

    db.exec(
      'DELETE FROM note_tags; DELETE FROM tags; DELETE FROM notes; DELETE FROM folders;',
    );
    const summary = await rebuildVaultIndex(db, root);

    expect(summary.notes).toBe(2);

    const tags = db
      .prepare(
        `SELECT t.name AS name FROM tags t
         JOIN note_tags nt ON nt.tag_id = t.id
         WHERE nt.note_id = ? ORDER BY t.name COLLATE NOCASE`,
      )
      .all(note.id) as unknown as { name: string }[];
    expect(tags.map((tag) => tag.name)).toEqual(['Alpha', 'beta']);
    expect(tagIds()).toEqual(['tag:alpha', 'tag:beta']);

    expect(folderRow('daily')).toMatchObject({ name: 'daily' });
    const dailyRow = db
      .prepare('SELECT id FROM notes WHERE rel_path = ?')
      .get('daily/2026-10-09.md') as unknown as { id: string };
    expect(dailyRow.id).toBe(daily.id);
  });
});

describe('templates', () => {
  const templatesDir = '.notia/templates';

  beforeEach(async () => {
    await fs.mkdir(path.join(root, templatesDir), { recursive: true });
  });

  it('ensureTemplatesDir creates .notia/templates when missing', async () => {
    await fs.rm(path.join(root, templatesDir), {
      recursive: true,
      force: true,
    });
    await expect(ensureTemplatesDir(root)).resolves.toBeUndefined();
    const stat = await fs.stat(path.join(root, templatesDir));
    expect(stat.isDirectory()).toBe(true);
  });

  it('ensureTemplatesDir is idempotent', async () => {
    await expect(ensureTemplatesDir(root)).resolves.toBeUndefined();
    await expect(ensureTemplatesDir(root)).resolves.toBeUndefined();
  });

  it('listTemplates returns empty array when directory has no templates', async () => {
    const list = await listTemplates(root);
    expect(list).toEqual([]);
  });

  it('listTemplates returns all .md templates with name and content', async () => {
    await fs.writeFile(
      path.join(root, templatesDir, 'default.md'),
      '# Template\n\n{{title}}\n',
      'utf-8',
    );
    await fs.writeFile(
      path.join(root, templatesDir, 'meeting.md'),
      '# Meeting\n\n## Agenda\n\n',
      'utf-8',
    );
    // Non-.md file should be ignored
    await fs.writeFile(
      path.join(root, templatesDir, 'README.txt'),
      'x',
      'utf-8',
    );

    const list = await listTemplates(root);
    expect(list).toHaveLength(2);
    expect(list[0].name).toBe('default');
    expect(list[0].filename).toBe('default.md');
    expect(list[0].content).toBe('# Template\n\n{{title}}\n');
    expect(list[1].name).toBe('meeting');
    expect(list[1].filename).toBe('meeting.md');
  });

  it('listTemplates sorts by name', async () => {
    await fs.writeFile(path.join(root, templatesDir, 'z.md'), 'z', 'utf-8');
    await fs.writeFile(path.join(root, templatesDir, 'a.md'), 'a', 'utf-8');

    const list = await listTemplates(root);
    expect(list.map((t) => t.name)).toEqual(['a', 'z']);
  });

  it('listTemplates returns empty array when directory does not exist', async () => {
    await fs.rm(path.join(root, templatesDir), {
      recursive: true,
      force: true,
    });
    const list = await listTemplates(root);
    expect(list).toEqual([]);
  });

  it('readTemplate returns content for existing template', async () => {
    await fs.writeFile(
      path.join(root, templatesDir, 'default.md'),
      '# Hello\n',
      'utf-8',
    );
    const content = await readTemplate(root, 'default.md');
    expect(content).toBe('# Hello\n');
  });

  it('readTemplate returns null for missing template', async () => {
    const content = await readTemplate(root, 'missing.md');
    expect(content).toBeNull();
  });

  it('readTemplate returns null for non-.md filename', async () => {
    const content = await readTemplate(root, 'README.txt');
    expect(content).toBeNull();
  });

  it('readTemplate returns null for path traversal filename', async () => {
    const content = await readTemplate(root, '../../../etc/passwd.md');
    expect(content).toBeNull();
  });
});
