import { describe, expect, it } from 'vite-plus/test';
import { DatabaseSync } from 'node:sqlite';

import { createDatabase } from './database';
import {
  LOCAL_USER_ID,
  getNote,
  getNoteTags,
  getStoredSettings,
  getTree,
  listDailyNotes,
  listFolders,
  listNotes,
  listNotesByTag,
  listNotePaths,
  listTags,
  listTagsWithCounts,
  listTrashedNotes,
  listUntaggedNotes,
  searchNotes,
  storeSettings,
} from './repositories';

function openDb(): DatabaseSync {
  return createDatabase(':memory:');
}

const at = 1_700_000_000_000;

function seedFolder(
  db: DatabaseSync,
  input: { id: string; name: string; parentId?: string | null },
): void {
  db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(input.id, input.name, input.parentId ?? null, at, at);
}

function seedNote(
  db: DatabaseSync,
  input: {
    id: string;
    title: string;
    content?: string;
    folderId?: string | null;
    deletedAt?: number | null;
    purgedAt?: number | null;
    relPath?: string | null;
  },
): void {
  db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, created_at, updated_at, deleted_at, purged_at, rel_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.id,
    input.folderId ?? null,
    input.title,
    input.content ?? '',
    at,
    at,
    input.deletedAt ?? null,
    input.purgedAt ?? null,
    input.relPath ?? null,
  );
}

function seedTag(db: DatabaseSync, id: string, name: string): void {
  db.prepare(
    `INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
  ).run(id, name, at, at);
}

function linkTag(
  db: DatabaseSync,
  noteId: string,
  tagId: string,
  input?: { deletedAt?: number | null },
): void {
  db.prepare(
    `INSERT INTO note_tags (id, note_id, tag_id, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(`${noteId}:${tagId}`, noteId, tagId, at, at, input?.deletedAt ?? null);
}

function softDeleteNote(db: DatabaseSync, id: string): void {
  db.prepare(`UPDATE notes SET deleted_at = ? WHERE id = ?`).run(at, id);
}

describe('folders repositories', () => {
  it('lists folders ordered by name and excludes soft-deleted ones', () => {
    const db = openDb();
    seedFolder(db, { id: 'b', name: 'Beta' });
    seedFolder(db, { id: 'a', name: 'alpha' });
    seedFolder(db, { id: 'gone', name: 'Gone' });
    db.prepare(`UPDATE folders SET deleted_at = ? WHERE id = ?`).run(
      at,
      'gone',
    );

    expect(listFolders(db).map((f) => f.id)).toEqual(['a', 'b']);
  });
});

describe('notes repositories', () => {
  it('lists active notes and reads one by id', () => {
    const db = openDb();
    seedNote(db, { id: 'n1', title: 'hello', content: 'world' });
    seedNote(db, { id: 'n2', title: 'gone' });
    softDeleteNote(db, 'n2');

    expect(listNotes(db).map((n) => n.id)).toEqual(['n1']);
    expect(getNote(db, 'n1')).toMatchObject({
      title: 'hello',
      content: 'world',
    });
    expect(getNote(db, 'n2')).toBeNull();
  });

  it('filters notes by folder', () => {
    const db = openDb();
    seedFolder(db, { id: 'f', name: 'folder' });
    seedNote(db, { id: 'in', title: 'in', folderId: 'f' });
    seedNote(db, { id: 'root', title: 'root' });

    expect(listNotes(db, 'f').map((n) => n.id)).toEqual(['in']);
  });
});

describe('tree', () => {
  it('builds nested tree with folders first, then root notes', () => {
    const db = openDb();
    seedFolder(db, { id: 'root', name: 'z-folder' });
    seedFolder(db, { id: 'child', name: 'a-child', parentId: 'root' });
    seedNote(db, { id: 'a-note', title: 'a-note', folderId: 'child' });
    seedNote(db, { id: 'b-root', title: 'b-root', folderId: null });

    const tree = getTree(db);
    expect(tree).toHaveLength(2); // folder + root note
    const folderNode = tree[0];
    expect(folderNode.type).toBe('folder');
    if (folderNode.type === 'folder') {
      expect(folderNode.children).toHaveLength(1);
      const childNode = folderNode.children[0];
      if (childNode.type === 'folder') {
        expect(childNode.children).toHaveLength(1);
      } else {
        throw new Error('expected nested folder');
      }
    }
    const noteNode = tree[1];
    if (noteNode.type === 'folder') throw new Error('expected root note');
    expect(noteNode.id).toBe('b-root');
  });
});

describe('note paths', () => {
  it('returns vault-relative paths for live notes only', () => {
    const db = openDb();
    seedNote(db, { id: 'a', title: 'a', relPath: 'folder/a.md' });
    seedNote(db, { id: 'b', title: 'b', relPath: 'b.md' });
    seedNote(db, { id: 'legacy', title: 'legacy' });
    seedNote(db, { id: 'deleted', title: 'deleted', relPath: 'x.md' });
    softDeleteNote(db, 'deleted');

    expect(listNotePaths(db)).toEqual([
      { id: 'a', relPath: 'folder/a.md' },
      { id: 'b', relPath: 'b.md' },
    ]);
  });
});

describe('daily notes', () => {
  it('lists dated notes under the root "daily" folder', () => {
    const db = openDb();
    seedFolder(db, { id: 'daily', name: 'daily' });
    seedNote(db, { id: 'd1', title: '2026-09-23', folderId: 'daily' });
    seedNote(db, { id: 'd2', title: '2026-09-24', folderId: 'daily' });
    // Non-daily notes inside the daily folder are excluded.
    seedNote(db, { id: 'scratch', title: 'scratch', folderId: 'daily' });
    // A same-titled note elsewhere is excluded.
    seedNote(db, { id: 'elsewhere', title: '2026-09-25', folderId: null });

    expect(listDailyNotes(db)).toEqual(['2026-09-23', '2026-09-24']);
  });
});

describe('search', () => {
  it('finds notes via FTS5 trigram with highlighted snippet', () => {
    const db = openDb();
    seedNote(db, {
      id: 'n1',
      title: 'memo',
      content: 'awesome notebook body text',
    });

    const results = searchNotes(db, 'notebook');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('n1');
    expect(results[0].snippet).toContain('<mark>notebook</mark>');
  });

  it('falls back to LIKE for queries shorter than 3 characters', () => {
    const db = openDb();
    seedNote(db, { id: 'n1', title: 'メモ', content: 'あいうえお本文' });

    const results = searchNotes(db, '本文');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('n1');
  });

  it('does not return soft-deleted notes', () => {
    const db = openDb();
    seedNote(db, {
      id: 'keep',
      title: 'keep me',
      content: 'unique-ish phrase',
    });
    seedNote(db, {
      id: 'gone',
      title: 'gone',
      content: 'another unique-ish phrase',
    });
    softDeleteNote(db, 'keep');

    const results = searchNotes(db, 'unique-ish');
    expect(results.map((r) => r.id)).toEqual(['gone']);
  });
});

describe('settings', () => {
  it('merges partial updates and defaults missing keys', () => {
    const db = openDb();
    expect(getStoredSettings(db).themeId).toBe('default-dark');

    const withTheme = storeSettings(db, { themeId: 'theme-kanagawa' });
    expect(withTheme.themeId).toBe('theme-kanagawa');
    expect(withTheme.fontSettings.size).toBe(14);

    const withFonts = storeSettings(db, { fontSettings: { size: 18 } });
    expect(withFonts.fontSettings.size).toBe(18);
    expect(withFonts.themeId).toBe('theme-kanagawa');

    expect(getStoredSettings(db).themeId).toBe('theme-kanagawa');
  });

  it('sanitizes unknown keymap overrides', () => {
    const db = openDb();
    const settings = storeSettings(db, {
      keymap: { 'app.save-note': 'Cmd+S', 'not-a-real-action': 'X' },
    });
    expect(settings.keymap['app.save-note']).toBe('mod+s');
    expect(settings.keymap['not-a-real-action']).toBeUndefined();
  });

  it('keeps sibling fields on a partial group update', () => {
    const db = openDb();
    storeSettings(db, {
      fontSettings: { ui: 'Inter', editor: 'Fira Code', size: 14 },
    });
    storeSettings(db, { fontSettings: { size: 20 } });
    expect(getStoredSettings(db).fontSettings).toEqual({
      ui: 'Inter',
      editor: 'Fira Code',
      size: 20,
    });

    storeSettings(db, { editor: { livePreview: true } });
    storeSettings(db, { editor: { vimMode: true } });
    expect(getStoredSettings(db).editor).toEqual({
      livePreview: true,
      vimMode: true,
    });
  });

  it('keeps the sibling graph field on a partial graph update', () => {
    const db = openDb();
    storeSettings(db, { graph: { linkDistance: 1.2 } });
    storeSettings(db, { graph: { gravity: 5 } });

    const stored = getStoredSettings(db);
    expect(stored.graph.linkDistance).toBe(1.2);
    expect(stored.graph.gravity).toBe(5);
  });

  it('leaves the graph section untouched for unrelated partial updates', () => {
    const db = openDb();
    storeSettings(db, { graph: { linkDistance: 1.2, gravity: 5 } });
    storeSettings(db, { themeId: 'theme-kanagawa' });

    const stored = getStoredSettings(db);
    expect(stored.graph).toEqual({ linkDistance: 1.2, gravity: 5 });
    expect(stored.themeId).toBe('theme-kanagawa');
  });

  it('clamps an out-of-range graph value stored in the database', () => {
    const db = openDb();
    db.prepare(
      `INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)`,
    ).run(LOCAL_USER_ID, JSON.stringify({ graph: { linkDistance: 99 } }), at);

    const stored = getStoredSettings(db);
    expect(stored.graph.linkDistance).toBe(2);
    expect(stored.graph.gravity).toBe(2);
  });
});

describe('tags repositories', () => {
  it('lists active tags sorted case-insensitively', () => {
    const db = openDb();
    seedTag(db, 't1', 'urgent');
    seedTag(db, 't2', 'Apple');
    seedTag(db, 't3', 'recipe');
    seedTag(db, 't4', 'gone');
    db.prepare(`UPDATE tags SET deleted_at = ? WHERE id = ?`).run(at, 't4');

    expect(listTags(db).map((t) => t.name)).toEqual([
      'Apple',
      'recipe',
      'urgent',
    ]);
  });

  it('reads back tags assigned to a note in name order', () => {
    const db = openDb();
    seedNote(db, { id: 'n', title: 'n' });
    seedTag(db, 'work', 'work');
    seedTag(db, 'urgent', 'urgent');
    linkTag(db, 'n', 'work');
    linkTag(db, 'n', 'urgent');

    expect(getNoteTags(db, 'n').map((t) => t.name)).toEqual(['urgent', 'work']);
  });

  it('filters notes by tag with OR semantics and excludes deleted links', () => {
    const db = openDb();
    seedNote(db, { id: 'a', title: 'alpha' });
    seedNote(db, { id: 'b', title: 'beta' });
    seedNote(db, { id: 'c', title: 'gamma' });
    seedTag(db, 'work', 'work');
    seedTag(db, 'recipe', 'recipe');
    linkTag(db, 'a', 'work');
    linkTag(db, 'b', 'recipe');
    // c's only link was deleted: the note must not match either tag.
    linkTag(db, 'c', 'recipe', { deletedAt: at });

    expect(listNotesByTag(db, ['work']).map((n) => n.id)).toEqual(['a']);
    expect(listNotesByTag(db, ['work', 'recipe']).map((n) => n.id)).toEqual([
      'a',
      'b',
    ]);
    expect(listNotesByTag(db, ['recipe']).map((n) => n.id)).toEqual(['b']);
    expect(listNotesByTag(db, [])).toHaveLength(0);
  });

  it('excludes soft-deleted notes from tag filtering', () => {
    const db = openDb();
    seedNote(db, { id: 'gone', title: 'gone' });
    seedTag(db, 'work', 'work');
    linkTag(db, 'gone', 'work');
    softDeleteNote(db, 'gone');

    expect(listNotesByTag(db, ['work'])).toHaveLength(0);
  });

  it('supports AND semantics for multiple tags', () => {
    const db = openDb();
    seedNote(db, { id: 'a', title: 'alpha' });
    seedNote(db, { id: 'b', title: 'beta' });
    seedNote(db, { id: 'c', title: 'gamma' });
    seedTag(db, 'work', 'work');
    seedTag(db, 'recipe', 'recipe');
    linkTag(db, 'a', 'work');
    linkTag(db, 'a', 'recipe');
    linkTag(db, 'b', 'work');
    linkTag(db, 'c', 'recipe');

    expect(
      listNotesByTag(db, ['work', 'recipe'], 'all').map((n) => n.id),
    ).toEqual(['a']);
    expect(
      listNotesByTag(db, ['work', 'recipe'], 'any').map((n) => n.id),
    ).toEqual(['a', 'b', 'c']);
  });

  it('counts only live notes per tag and records the last use', () => {
    const db = openDb();
    seedNote(db, { id: 'a', title: 'alpha' });
    seedNote(db, { id: 'b', title: 'beta' });
    seedNote(db, { id: 'trashed', title: 'trashed', deletedAt: at });
    seedNote(db, { id: 'purged', title: 'purged', purgedAt: at });
    seedTag(db, 'work', 'work');
    seedTag(db, 'unused', 'unused');
    for (const id of ['a', 'b', 'trashed', 'purged']) linkTag(db, id, 'work');

    const counts = new Map(listTagsWithCounts(db).map((tag) => [tag.id, tag]));
    expect(counts.get('work')?.noteCount).toBe(2);
    expect(counts.get('work')?.lastUsedAt).toBe(at);
    expect(counts.get('unused')?.noteCount).toBe(0);
    expect(counts.get('unused')?.lastUsedAt).toBeNull();
  });

  it('lists only live notes without any active tag', () => {
    const db = openDb();
    seedNote(db, { id: 'tagged', title: 'tagged' });
    seedNote(db, { id: 'untagged', title: 'untagged' });
    seedNote(db, { id: 'trashed', title: 'trashed', deletedAt: at });
    seedNote(db, { id: 'purged', title: 'purged', purgedAt: at });
    seedNote(db, { id: 'orphan', title: 'orphan' });
    seedTag(db, 'work', 'work');
    seedTag(db, 'deleted-tag', 'deleted-tag');
    db.prepare(`UPDATE tags SET deleted_at = ? WHERE id = ?`).run(
      at,
      'deleted-tag',
    );
    linkTag(db, 'tagged', 'work');
    linkTag(db, 'orphan', 'deleted-tag');

    expect(listUntaggedNotes(db).map((n) => n.id)).toEqual([
      'orphan',
      'untagged',
    ]);
  });
});

describe('trash repositories', () => {
  it('lists only soft-deleted, non-purged notes newest first', () => {
    const db = openDb();
    seedNote(db, { id: 'a', title: 'a', deletedAt: at - 1000 });
    seedNote(db, { id: 'b', title: 'b', deletedAt: at });
    seedNote(db, {
      id: 'purged',
      title: 'purged',
      deletedAt: at,
      purgedAt: at,
    });
    seedNote(db, { id: 'live', title: 'live' });

    const trashed = listTrashedNotes(db);
    expect(trashed.map((n) => n.id)).toEqual(['b', 'a']);
    expect(trashed[0]).toMatchObject({
      title: 'b',
      folderId: null,
      deletedAt: at,
    });
  });

  it('reads trash retention from settings with a 30-day default', () => {
    const db = openDb();
    expect(getStoredSettings(db).trash.retentionDays).toBe(30);

    storeSettings(db, { trash: { retentionDays: 7 } });
    expect(getStoredSettings(db).trash.retentionDays).toBe(7);

    // 不正値は既定へ
    storeSettings(db, { trash: { retentionDays: 0 } });
    expect(getStoredSettings(db).trash.retentionDays).toBe(30);
  });
});
