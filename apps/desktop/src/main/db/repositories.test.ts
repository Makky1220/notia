import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';

import { createDatabase } from './database';
import {
  createFolder,
  createNote,
  createTag,
  deleteFolder,
  deleteNote,
  deleteTag,
  getFolder,
  getNote,
  getNoteTags,
  getOrCreateDailyNote,
  getStoredSettings,
  getTag,
  getTree,
  listDailyNotes,
  listFolders,
  listNotes,
  listNotesByTag,
  listTags,
  listTrashedNotes,
  purgeAllTrashed,
  purgeNote,
  renameFolder,
  renameNote,
  renameTag,
  restoreNote,
  saveNoteContent,
  searchNotes,
  setNoteTags,
  storeSettings,
  sweepExpiredTrash,
} from './repositories';

function openDb(): DatabaseSync {
  const db = createDatabase(':memory:');
  return db;
}

describe('notes repositories', () => {
  it('creates, reads, updates, renames and soft-deletes a note', () => {
    const db = openDb();

    const note = createNote(db, { title: 'hello', content: 'world' });
    expect(note.id).toBeTruthy();
    expect(getNote(db, note.id)).toMatchObject({
      title: 'hello',
      content: 'world',
    });

    saveNoteContent(db, note.id, 'updated body');
    expect(getNote(db, note.id)?.content).toBe('updated body');

    renameNote(db, note.id, 'renamed');
    expect(getNote(db, note.id)?.title).toBe('renamed');

    deleteNote(db, note.id);
    expect(getNote(db, note.id)).toBeNull();
    expect(listNotes(db)).toHaveLength(0);
  });

  it('keeps title when only content changes and vice versa', () => {
    const db = openDb();
    const note = createNote(db, { title: 't', content: 'c' });

    saveNoteContent(db, note.id, 'c2');
    expect(getNote(db, note.id)).toMatchObject({ title: 't', content: 'c2' });

    renameNote(db, note.id, 't2');
    expect(getNote(db, note.id)).toMatchObject({ title: 't2', content: 'c2' });
  });

  it('keeps an empty title as-is and can still rename it later', () => {
    const db = openDb();

    const note = createNote(db, { title: '', content: 'body' });
    expect(note.title).toBe('');
    expect(getNote(db, note.id)?.title).toBe('');

    renameNote(db, note.id, 'named later');
    expect(getNote(db, note.id)?.title).toBe('named later');
  });

  it('exposes an untitled note in the tree with an empty name', () => {
    const db = openDb();
    const note = createNote(db, { title: '', content: 'body' });

    const rootNotes = getTree(db).filter((n) => n.type === 'note');
    expect(rootNotes.map((n) => n.id)).toContain(note.id);
    expect(rootNotes.find((n) => n.id === note.id)?.name).toBe('');
  });

  it('still finds an untitled note by its content', () => {
    const db = openDb();
    const note = createNote(db, {
      title: '',
      content: 'searchable body text',
    });

    const results = searchNotes(db, 'searchable');
    expect(results.map((r) => r.id)).toEqual([note.id]);
  });
});

describe('folders repositories', () => {
  it('supports nested folders and cascading soft delete', () => {
    const db = openDb();
    const root = createFolder(db, { name: 'root' });
    const child = createFolder(db, { name: 'child', parentId: root.id });
    const noteA = createNote(db, { title: 'a', folderId: root.id });
    const noteB = createNote(db, { title: 'b', folderId: child.id });

    expect(listFolders(db)).toHaveLength(2);
    expect(getFolder(db, root.id)).toMatchObject({ name: 'root' });

    // Renaming updates the folder.
    renameFolder(db, root.id, 'renamed-root');
    expect(getFolder(db, root.id)?.name).toBe('renamed-root');

    // Deleting the root removes both folders and both notes (soft).
    const deletedNoteIds = deleteFolder(db, root.id);
    expect(deletedNoteIds.sort()).toEqual([noteA.id, noteB.id].sort());
    expect(listFolders(db)).toHaveLength(0);
    expect(listNotes(db)).toHaveLength(0);
  });
});

describe('tree', () => {
  it('builds nested tree with folders first, then root notes', () => {
    const db = openDb();
    const root = createFolder(db, { name: 'z-folder' });
    const child = createFolder(db, { name: 'a-child', parentId: root.id });
    createNote(db, { title: 'a-note', folderId: child.id });
    const rootNote = createNote(db, { title: 'b-root', folderId: null });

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
    expect(noteNode.id).toBe(rootNote.id);
  });
});

describe('daily notes', () => {
  it('creates a daily note idempotently under daily/ and lists dates', () => {
    const db = openDb();
    const first = getOrCreateDailyNote(db, '2026-09-23');
    expect(first.created).toBe(true);
    const again = getOrCreateDailyNote(db, '2026-09-23');
    expect(again.created).toBe(false);
    expect(again.note.id).toBe(first.note.id);

    getOrCreateDailyNote(db, '2026-09-24');
    expect(listDailyNotes(db)).toEqual(['2026-09-23', '2026-09-24']);

    // Non-daily notes inside the daily folder are excluded from the list.
    const dailyFolder = listFolders(db).find((f) => f.name === 'daily');
    createNote(db, { title: 'scratch', folderId: dailyFolder?.id ?? null });
    expect(listDailyNotes(db)).toEqual(['2026-09-23', '2026-09-24']);
  });
});

describe('search', () => {
  it('finds notes via FTS5 trigram with highlighted snippet', () => {
    const db = openDb();
    const note = createNote(db, {
      title: 'memo',
      content: 'awesome notebook body text',
    });

    const results = searchNotes(db, 'notebook');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(note.id);
    expect(results[0].snippet).toContain('<mark>notebook</mark>');
  });

  it('falls back to LIKE for queries shorter than 3 characters', () => {
    const db = openDb();
    const note = createNote(db, { title: 'メモ', content: 'あいうえお本文' });

    const results = searchNotes(db, '本文');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(note.id);
  });

  it('does not return soft-deleted notes', () => {
    const db = openDb();
    const note = createNote(db, {
      title: 'keep me',
      content: 'unique-ish phrase',
    });
    createNote(db, { title: 'gone', content: 'another unique-ish phrase' });

    deleteNote(db, note.id);
    const results = searchNotes(db, 'unique-ish');
    expect(results.map((r) => r.id)).not.toContain(note.id);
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
});

describe('tags repositories', () => {
  it('creates, lists, renames and soft-deletes a tag', () => {
    const db = openDb();

    const tag = createTag(db, 'work');
    expect(tag.name).toBe('work');
    expect(listTags(db).map((t) => t.name)).toEqual(['work']);

    expect(renameTag(db, tag.id, '  office  ')?.name).toBe('office');
    expect(listTags(db).map((t) => t.name)).toEqual(['office']);

    deleteTag(db, tag.id);
    expect(listTags(db)).toHaveLength(0);
  });

  it('sorts tags by name case-insensitively', () => {
    const db = openDb();
    createTag(db, 'urgent');
    createTag(db, 'Apple');
    createTag(db, 'recipe');

    expect(listTags(db).map((t) => t.name)).toEqual([
      'Apple',
      'recipe',
      'urgent',
    ]);
  });

  it('upserts a same-name tag regardless of case instead of duplicating', () => {
    const db = openDb();
    const first = createTag(db, 'work');
    const again = createTag(db, '  WORK  ');

    expect(again.id).toBe(first.id);
    expect(listTags(db)).toHaveLength(1);
  });

  it('refuses to rename a tag onto another live tag name', () => {
    const db = openDb();
    const work = createTag(db, 'work');
    const office = createTag(db, 'office');

    expect(renameTag(db, office.id, '  WORK ')).toBeNull();
    expect(getTag(db, work.id)?.name).toBe('work');
    expect(getTag(db, office.id)?.name).toBe('office');
    expect(listTags(db)).toHaveLength(2);
  });

  it('allows renaming a tag to a name only a soft-deleted tag still holds', () => {
    const db = openDb();
    const old = createTag(db, 'work');
    deleteTag(db, old.id);
    const fresh = createTag(db, 'work');

    expect(fresh.id).not.toBe(old.id);
    expect(renameTag(db, fresh.id, 'Work')?.name).toBe('Work');
  });

  it('rejects an empty tag name', () => {
    const db = openDb();
    expect(() => createTag(db, '   ')).toThrow(/must not be empty/);
    expect(() => renameTag(db, 'missing', '')).toThrow(/must not be empty/);
  });

  it('recreates a tag whose name was released by deletion', () => {
    const db = openDb();
    const first = createTag(db, 'work');
    deleteTag(db, first.id);

    const second = createTag(db, 'work');
    expect(second.id).not.toBe(first.id);
    expect(listTags(db).map((t) => t.id)).toEqual([second.id]);
  });

  it('assigns multiple tags to a note and reads them back', () => {
    const db = openDb();
    const note = createNote(db, { title: 'n' });
    const work = createTag(db, 'work');
    const urgent = createTag(db, 'urgent');

    const assigned = setNoteTags(db, note.id, [work.id, urgent.id]);
    expect(assigned.map((t) => t.name)).toEqual(['urgent', 'work']);
    expect(getNoteTags(db, note.id).map((t) => t.id)).toEqual([
      urgent.id,
      work.id,
    ]);
  });

  it('applies the set difference when tags are removed', () => {
    const db = openDb();
    const note = createNote(db, { title: 'n' });
    const work = createTag(db, 'work');
    const urgent = createTag(db, 'urgent');
    setNoteTags(db, note.id, [work.id, urgent.id]);

    const remaining = setNoteTags(db, note.id, [work.id]);
    expect(remaining.map((t) => t.id)).toEqual([work.id]);
  });

  it('re-assigning a removed tag revives the existing link', () => {
    const db = openDb();
    const note = createNote(db, { title: 'n' });
    const work = createTag(db, 'work');

    setNoteTags(db, note.id, [work.id]);
    setNoteTags(db, note.id, []);
    expect(getNoteTags(db, note.id)).toHaveLength(0);

    const back = setNoteTags(db, note.id, [work.id]);
    expect(back.map((t) => t.id)).toEqual([work.id]);
  });

  it('ignores unknown and deleted tag ids in assignment', () => {
    const db = openDb();
    const note = createNote(db, { title: 'n' });
    const gone = createTag(db, 'gone');
    deleteTag(db, gone.id);

    const assigned = setNoteTags(db, note.id, [gone.id, 'no-such-tag']);
    expect(assigned).toHaveLength(0);
  });

  it('detaches a deleted tag from notes but keeps the notes', () => {
    const db = openDb();
    const note = createNote(db, { title: 'survivor' });
    const work = createTag(db, 'work');
    const urgent = createTag(db, 'urgent');
    setNoteTags(db, note.id, [work.id, urgent.id]);

    deleteTag(db, work.id);

    expect(getNoteTags(db, note.id).map((t) => t.name)).toEqual(['urgent']);
    expect(getNote(db, note.id)).not.toBeNull();
    expect(listNotesByTag(db, [work.id])).toHaveLength(0);
  });

  it('filters notes by tag with OR semantics', () => {
    const db = openDb();
    const work = createTag(db, 'work');
    const recipe = createTag(db, 'recipe');
    const a = createNote(db, { title: 'alpha' });
    const b = createNote(db, { title: 'beta' });
    const c = createNote(db, { title: 'gamma' });
    setNoteTags(db, a.id, [work.id]);
    setNoteTags(db, b.id, [recipe.id]);
    setNoteTags(db, c.id, [work.id, recipe.id]);

    expect(listNotesByTag(db, [work.id]).map((n) => n.id)).toEqual([
      a.id,
      c.id,
    ]);
    expect(listNotesByTag(db, [work.id, recipe.id]).map((n) => n.id)).toEqual([
      a.id,
      b.id,
      c.id,
    ]);
    expect(listNotesByTag(db, [])).toHaveLength(0);
  });

  it('excludes soft-deleted notes from tag filtering', () => {
    const db = openDb();
    const work = createTag(db, 'work');
    const note = createNote(db, { title: 'gone' });
    setNoteTags(db, note.id, [work.id]);

    deleteNote(db, note.id);
    expect(listNotesByTag(db, [work.id])).toHaveLength(0);
  });

  it('supports non-latin, emoji and long tag names', () => {
    const db = openDb();
    const note = createNote(db, { title: 'n' });
    for (const name of ['日本語', '🎯 urgent', 'x'.repeat(200)]) {
      expect(createTag(db, name).name).toBe(name);
    }
    const all = listTags(db);
    setNoteTags(
      db,
      note.id,
      all.map((t) => t.id),
    );
    expect(getNoteTags(db, note.id)).toHaveLength(all.length);
  });
});

describe('trash repositories', () => {
  it('lists only soft-deleted, non-purged notes newest first', () => {
    const db = openDb();
    const a = createNote(db, { title: 'a' });
    const b = createNote(db, { title: 'b' });
    deleteNote(db, a.id);
    deleteNote(db, b.id);

    const trashed = listTrashedNotes(db);
    expect(trashed.map((n) => n.id)).toEqual([b.id, a.id]);
    expect(trashed[0]).toMatchObject({
      title: 'b',
      folderId: null,
      deletedAt: expect.any(Number),
    });

    const live = createNote(db, { title: 'live' });
    expect(listTrashedNotes(db).map((n) => n.id)).not.toContain(live.id);
  });

  it('restore clears deleted_at and enqueues the change', () => {
    const db = openDb();
    const note = createNote(db, { title: 'back' });
    deleteNote(db, note.id);
    expect(getNote(db, note.id)).toBeNull();

    const restored = restoreNote(db, note.id);
    expect(restored).not.toBeNull();
    expect(restored!.title).toBe('back');
    expect(getNote(db, note.id)).not.toBeNull();
    expect(listTrashedNotes(db)).toHaveLength(0);

    const pending = db
      .prepare(
        `SELECT COUNT(*) AS count FROM outbox
         WHERE entity = 'note' AND entity_id = ?`,
      )
      .get(note.id) as { count: number };
    expect(pending.count).toBe(1);
  });

  it('restore refuses purged and unknown notes', () => {
    const db = openDb();
    const note = createNote(db, { title: 'gone' });
    deleteNote(db, note.id);
    purgeNote(db, note.id);
    expect(restoreNote(db, note.id)).toBeNull();
    expect(restoreNote(db, 'no-such-id')).toBeNull();
  });

  it('purge marks purged_at, drops it from lists and purges its tags', () => {
    const db = openDb();
    const note = createNote(db, { title: 'vanish' });
    const tag = createTag(db, 'work');
    setNoteTags(db, note.id, [tag.id]);
    deleteNote(db, note.id);

    expect(purgeNote(db, note.id)).toBe(true);
    expect(listTrashedNotes(db)).toHaveLength(0);
    expect(listNotes(db)).toHaveLength(0);

    const relinkCount = db
      .prepare(
        `SELECT COUNT(*) AS count FROM note_tags
         WHERE note_id = ? AND purged_at IS NULL AND deleted_at IS NULL`,
      )
      .get(note.id) as { count: number };
    expect(relinkCount.count).toBe(0);

    const purged = db
      .prepare(`SELECT purged_at FROM notes WHERE id = ?`)
      .get(note.id) as { purged_at: number | null };
    expect(purged.purged_at).not.toBeNull();

    // 同一ノートの再 purge は false
    expect(purgeNote(db, note.id)).toBe(false);
    // purged ノートは通常操作から見えない
    expect(getNote(db, note.id)).toBeNull();
  });

  it('purge all empties the trash list', () => {
    const db = openDb();
    const a = createNote(db, { title: 'a' });
    const b = createNote(db, { title: 'b' });
    deleteNote(db, a.id);
    deleteNote(db, b.id);

    expect(purgeAllTrashed(db)).toBe(2);
    expect(listTrashedNotes(db)).toHaveLength(0);
  });

  it('sweep purges only notes past the retention window', () => {
    const db = openDb();
    const old = createNote(db, { title: 'old' });
    const recent = createNote(db, { title: 'recent' });
    deleteNote(db, old.id);
    deleteNote(db, recent.id);

    // 30 日前に削除済み扱いにする
    const thirtyOneDaysAgo = Date.now() - 31 * 24 * 60 * 60 * 1000;
    db.prepare(`UPDATE notes SET deleted_at = ? WHERE id = ?`).run(
      thirtyOneDaysAgo,
      old.id,
    );

    // 既定 30 日
    expect(sweepExpiredTrash(db)).toBe(1);
    expect(listTrashedNotes(db).map((n) => n.id)).toEqual([recent.id]);

    // 不正値（0 / 非数値）は既定値へ
    expect(sweepExpiredTrash(db, 0)).toBe(0);
    expect(sweepExpiredTrash(db, Number.NaN)).toBe(0);

    // 巨大 retention なら何も purge しない（recent は 30 日未満のまま）
    expect(sweepExpiredTrash(db, 365)).toBe(0);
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
