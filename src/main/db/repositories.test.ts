import { describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';

import { createDatabase } from './database';
import {
  createFolder,
  createNote,
  deleteFolder,
  deleteNote,
  getFolder,
  getNote,
  getOrCreateDailyNote,
  getStoredSettings,
  getTree,
  listDailyNotes,
  listFolders,
  listNotes,
  renameFolder,
  renameNote,
  saveNoteContent,
  searchNotes,
  storeSettings,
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
