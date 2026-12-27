import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { emptyTagRegistry, parseTagRegistry } from '#shared/tag-meta';

import { createDatabase } from '../db/database';
import {
  listTagSummaries,
  mergeTagSummaries,
  pruneTagRegistry,
  readTagRegistry,
  registerTags,
  removeTagFromRegistry,
  renameTagInRegistry,
  reorderTagRegistry,
  setTagColorInRegistry,
  tagRegistryPath,
} from './tag-meta';

let root: string;
let db: DatabaseSync;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'tag-meta-'));
  db = createDatabase(':memory:');
});

afterEach(async () => {
  db.close();
  await fs.rm(root, { recursive: true, force: true });
});

describe('tag registry file', () => {
  it('reads a missing registry as empty', async () => {
    await expect(readTagRegistry(root)).resolves.toEqual(emptyTagRegistry());
  });

  it('registers tags in call order and keeps existing entries', async () => {
    await registerTags(root, [{ id: 'tag:work', name: 'Work' }]);
    await registerTags(root, [
      { id: 'tag:work', name: 'WORK' },
      { id: 'tag:idea', name: 'idea' },
    ]);

    const registry = await readTagRegistry(root);
    expect(registry.tags).toEqual([
      { id: 'tag:work', name: 'Work', color: null },
      { id: 'tag:idea', name: 'idea', color: null },
    ]);

    const raw = await fs.readFile(tagRegistryPath(root), 'utf-8');
    expect(raw.endsWith('\n')).toBe(true);
    expect(JSON.parse(raw)).toMatchObject({ version: 1 });
  });

  it('ignores a malformed registry instead of throwing', async () => {
    await fs.mkdir(path.dirname(tagRegistryPath(root)), { recursive: true });
    await fs.writeFile(tagRegistryPath(root), '{ not json', 'utf-8');

    await expect(readTagRegistry(root)).resolves.toEqual(emptyTagRegistry());
  });

  it('drops invalid and duplicate entries while keeping valid ones', async () => {
    await fs.mkdir(path.dirname(tagRegistryPath(root)), { recursive: true });
    await fs.writeFile(
      tagRegistryPath(root),
      JSON.stringify({
        version: 1,
        tags: [
          { id: 'tag:work', name: 'Work', color: 'blue' },
          { id: 'tag:work', name: 'Dup', color: 'red' },
          { id: 'note:1', name: 'Not a tag' },
          { id: 'tag:idea', name: '  ', color: 'nope' },
        ],
      }),
      'utf-8',
    );

    const registry = await readTagRegistry(root);
    expect(registry.tags).toEqual([
      { id: 'tag:work', name: 'Work', color: 'blue' },
      { id: 'tag:idea', name: 'idea', color: null },
    ]);
  });

  it('serializes concurrent colour and reorder writes', async () => {
    await registerTags(root, [
      { id: 'tag:a', name: 'a' },
      { id: 'tag:b', name: 'b' },
    ]);
    await Promise.all([
      setTagColorInRegistry(root, 'tag:a', 'a', 'red'),
      reorderTagRegistry(root, [
        { id: 'tag:b', name: 'b' },
        { id: 'tag:a', name: 'a' },
      ]),
    ]);

    const registry = await readTagRegistry(root);
    expect(registry.tags.map((tag) => tag.id)).toEqual(['tag:b', 'tag:a']);
    expect(registry.tags.find((tag) => tag.id === 'tag:a')?.color).toBe('red');
  });
});

describe('registry mutations', () => {
  it('moves colour and position on rename', async () => {
    await registerTags(root, [{ id: 'tag:old', name: 'old' }]);
    await setTagColorInRegistry(root, 'tag:old', 'old', 'green');

    await renameTagInRegistry(root, 'tag:old', 'tag:new', 'new');
    const registry = await readTagRegistry(root);
    expect(registry.tags).toEqual([
      { id: 'tag:new', name: 'new', color: 'green' },
    ]);
  });

  it('keeps the survivor entry on rename-to-merge', async () => {
    await registerTags(root, [
      { id: 'tag:old', name: 'old' },
      { id: 'tag:keep', name: 'keep' },
    ]);
    await setTagColorInRegistry(root, 'tag:old', 'old', 'red');
    await setTagColorInRegistry(root, 'tag:keep', 'keep', 'blue');
    await reorderTagRegistry(root, [
      { id: 'tag:keep', name: 'keep' },
      { id: 'tag:old', name: 'old' },
    ]);

    await renameTagInRegistry(root, 'tag:old', 'tag:keep', 'keep');
    const registry = await readTagRegistry(root);
    expect(registry.tags).toEqual([
      { id: 'tag:keep', name: 'keep', color: 'blue' },
    ]);
  });

  it('removes an entry and clears a colour', async () => {
    await registerTags(root, [{ id: 'tag:a', name: 'a' }]);
    await setTagColorInRegistry(root, 'tag:a', 'a', 'pink');
    await setTagColorInRegistry(root, 'tag:a', 'a', null);
    expect((await readTagRegistry(root)).tags[0].color).toBeNull();

    await removeTagFromRegistry(root, 'tag:a');
    expect((await readTagRegistry(root)).tags).toEqual([]);
  });

  it('prunes entries not kept by any note', async () => {
    await registerTags(root, [
      { id: 'tag:a', name: 'a' },
      { id: 'tag:b', name: 'b' },
    ]);
    await setTagColorInRegistry(root, 'tag:b', 'b', 'green');

    await pruneTagRegistry(root, ['tag:b']);
    expect((await readTagRegistry(root)).tags).toEqual([
      { id: 'tag:b', name: 'b', color: 'green' },
    ]);
  });

  it('does not rewrite the registry when pruning changes nothing', async () => {
    await registerTags(root, [{ id: 'tag:a', name: 'a' }]);
    const before = await fs.stat(tagRegistryPath(root));
    await new Promise((resolve) => setTimeout(resolve, 20));

    await pruneTagRegistry(root, ['tag:a']);

    const after = await fs.stat(tagRegistryPath(root));
    expect(after.mtimeMs).toBe(before.mtimeMs);
  });

  it('appends registry entries omitted from a reorder call', async () => {
    await registerTags(root, [
      { id: 'tag:a', name: 'a' },
      { id: 'tag:b', name: 'b' },
    ]);
    await reorderTagRegistry(root, [{ id: 'tag:b', name: 'b' }]);
    expect((await readTagRegistry(root)).tags.map((tag) => tag.id)).toEqual([
      'tag:b',
      'tag:a',
    ]);
  });
});

describe('summaries', () => {
  it('merges registry order, colours and DB counts', () => {
    const summaries = mergeTagSummaries(
      [
        {
          id: 'tag:work',
          name: 'Work',
          createdAt: 1,
          updatedAt: 2,
          noteCount: 3,
          lastUsedAt: 9,
        },
        {
          id: 'tag:idea',
          name: 'idea',
          createdAt: 1,
          updatedAt: 1,
          noteCount: 0,
          lastUsedAt: null,
        },
      ],
      {
        version: 1,
        tags: [
          { id: 'tag:unused', name: 'Unused', color: 'violet' },
          { id: 'tag:idea', name: 'IDEA', color: 'amber' },
        ],
      },
    );

    // Registry order first (only entries still present in the DB), DB name
    // wins, then DB-only tags by name. The unused registry-only entry is
    // omitted from the sidebar model.
    expect(summaries.map((tag) => tag.id)).toEqual(['tag:idea', 'tag:work']);
    expect(summaries[0]).toMatchObject({
      name: 'idea',
      noteCount: 0,
      color: 'amber',
      order: 0,
    });
    expect(summaries[1]).toMatchObject({
      name: 'Work',
      noteCount: 3,
      lastUsedAt: 9,
      color: null,
      order: 1,
    });
  });

  it('reads the registry and DB together', async () => {
    db.prepare(
      `INSERT INTO tags (id, name, created_at, updated_at)
       VALUES ('tag:work', 'Work', 1, 1)`,
    ).run();
    await registerTags(root, [
      { id: 'tag:idea', name: 'idea' },
      { id: 'tag:work', name: 'Work' },
    ]);
    await setTagColorInRegistry(root, 'tag:work', 'Work', 'teal');

    const summaries = await listTagSummaries(db, root);
    expect(summaries.map((tag) => tag.id)).toEqual(['tag:work']);
    expect(summaries[0].color).toBe('teal');
  });
});

describe('parseTagRegistry', () => {
  it('accepts only tag: prefixed ids', () => {
    expect(
      parseTagRegistry({
        tags: [
          { id: 'tag:ok', name: 'ok' },
          { id: 'folder:x', name: 'x' },
        ],
      }).tags.map((tag) => tag.id),
    ).toEqual(['tag:ok']);
  });
});
