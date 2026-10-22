import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  getNote,
  getNoteTags,
  listFolders,
  listNotes,
} from '../db/repositories';
import { migrate } from '../db/schema';
import { importMarkdownIntoVault } from './vault-import';
import { readVaultFile, type VaultFileRead } from './vault-store';

let root: string;
let srcDir: string;
let db: DatabaseSync;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-import-root-'));
  srcDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-import-src-'));
  db = new DatabaseSync(':memory:');
  migrate(db);
});

afterEach(async () => {
  db.close();
  await fs.rm(root, { recursive: true, force: true });
  await fs.rm(srcDir, { recursive: true, force: true });
});

async function putSource(rel: string, content: string): Promise<void> {
  const abs = path.join(srcDir, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, 'utf-8');
}

async function readNote(rel: string): Promise<VaultFileRead> {
  const read = await readVaultFile(root, rel);
  if (!read.ok) throw new Error(`expected ${rel} to be readable`);
  return read;
}

async function exists(rel: string): Promise<boolean> {
  return fs.stat(path.join(root, rel)).then(
    () => true,
    () => false,
  );
}

describe('importMarkdownIntoVault', () => {
  it('imports markdown recursively and mirrors folders', async () => {
    await putSource('welcome.md', '# Welcome\n\nHello');
    await putSource('ideas/roadmap.md', '## Roadmap');
    await putSource('ideas/deep/meta.md', 'meta');
    await putSource('notes.txt', 'ignored');

    const summary = await importMarkdownIntoVault(db, root, srcDir);

    expect(summary).toMatchObject({ imported: 3, skipped: 0, failed: 0 });
    expect(summary.errors).toEqual([]);

    expect(
      listNotes(db)
        .map((note) => note.title)
        .sort(),
    ).toEqual(['meta', 'roadmap', 'welcome']);

    const folders = listFolders(db);
    expect(folders.map((folder) => folder.name).sort()).toEqual([
      'deep',
      'ideas',
    ]);
    const ideas = folders.find((folder) => folder.name === 'ideas')!;
    const deep = folders.find((folder) => folder.name === 'deep')!;
    expect(ideas.parentId).toBeNull();
    expect(deep.parentId).toBe(ideas.id);

    expect(await exists('ideas/.gitkeep')).toBe(true);
    expect(await exists('ideas/deep/.gitkeep')).toBe(true);
    expect((await readNote('ideas/deep/meta.md')).body).toBe('meta');
  });

  it('skips files whose title already exists in the target folder', async () => {
    await putSource('welcome.md', 'one');
    await putSource('ideas/roadmap.md', 'two');

    await importMarkdownIntoVault(db, root, srcDir);
    const second = await importMarkdownIntoVault(db, root, srcDir);

    expect(second).toMatchObject({ imported: 0, skipped: 2, failed: 0 });
    expect(listNotes(db)).toHaveLength(2);
    expect((await readNote('welcome.md')).body).toBe('one');
  });

  it('ignores non-markdown files and excluded directories', async () => {
    await putSource('real.md', 'body');
    await putSource('.git/hidden.md', 'hidden');
    await putSource('node_modules/dep.md', 'dep');
    await putSource('readme.txt', 'text');

    const summary = await importMarkdownIntoVault(db, root, srcDir);

    expect(summary).toMatchObject({ imported: 1, skipped: 0, failed: 0 });
    expect(listNotes(db).map((note) => note.title)).toEqual(['real']);
  });

  it('strips parseable frontmatter while keeping id and tags', async () => {
    await putSource(
      'note.md',
      [
        '---',
        'id: fixed-id',
        'tags: [Work, 企画]',
        'created: 111',
        'updated: 222',
        '---',
        'hello body',
      ].join('\n'),
    );

    const summary = await importMarkdownIntoVault(db, root, srcDir);

    expect(summary).toMatchObject({ imported: 1, skipped: 0, failed: 0 });
    const note = getNote(db, 'fixed-id');
    expect(note?.title).toBe('note');
    expect(note?.content).toBe('hello body');

    const file = await readNote('note.md');
    expect(file.data.id).toBe('fixed-id');
    expect(file.data.tags).toEqual(['Work', '企画']);
    expect(file.body).toBe('hello body');
    expect(getNoteTags(db, 'fixed-id').map((tag) => tag.name)).toEqual([
      'Work',
      '企画',
    ]);
  });

  it('skips a file whose frontmatter id is already indexed', async () => {
    await putSource('one.md', '---\nid: shared-id\n---\nbody');
    await importMarkdownIntoVault(db, root, srcDir);

    // A differently-titled file carrying the same frontmatter id is the same
    // note, so it is skipped rather than duplicated.
    await fs.rm(path.join(srcDir, 'one.md'));
    await putSource('two.md', '---\nid: shared-id\n---\nother');
    const second = await importMarkdownIntoVault(db, root, srcDir);

    expect(second).toMatchObject({ imported: 0, skipped: 1, failed: 0 });
    expect(listNotes(db).map((note) => note.title)).toEqual(['one']);
  });

  it('treats an unparseable frontmatter file as a verbatim body', async () => {
    const raw = '---\nnot a valid line\n---\nbody text';
    await putSource('broken.md', raw);

    const summary = await importMarkdownIntoVault(db, root, srcDir);

    expect(summary).toMatchObject({ imported: 1, skipped: 0, failed: 0 });
    const note = listNotes(db)[0];
    expect(note.title).toBe('broken');
    const file = await readNote('broken.md');
    expect(file.body).toBe(raw);
    expect(file.data.tags).toBeUndefined();
  });

  it('records per-file failures and continues', async () => {
    await putSource('good.md', 'ok');
    await putSource('ideas/bad.md', 'body');
    // A regular file where the importer wants a directory makes that folder
    // fail; the sibling file must still import.
    await fs.writeFile(path.join(root, 'ideas'), 'blocker', 'utf-8');

    const summary = await importMarkdownIntoVault(db, root, srcDir);

    expect(summary).toMatchObject({ imported: 1, skipped: 0, failed: 1 });
    expect(summary.errors).toHaveLength(1);
    expect(summary.errors[0]).toContain('ideas/bad.md');
    expect(listNotes(db).map((note) => note.title)).toEqual(['good']);
  });
});
