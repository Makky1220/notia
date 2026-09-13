import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { closeDb, initWithConfig } from '../client';
import { getClient } from '../client';
import { runMigrations } from '../migrate';
import {
  createDailyNote,
  createFolder,
  createNote,
  deleteFolder,
  deleteNote,
  listDailyNotes,
  readTree,
  readNoteContent,
  renameFolder,
  renameNote,
  saveNoteContent,
} from '../repo';
import { freshDbUrl } from './setup';

describe('repo', () => {
  beforeEach(async () => {
    await initWithConfig({ url: freshDbUrl(), offline: true });
    await runMigrations(getClient());
  });
  afterEach(async () => {
    await closeDb();
  });

  it('creates folders/notes, renames, reads tree', async () => {
    const root = await createFolder('Root', null);
    const sub = await createFolder('Sub', root.id);
    const note = await createNote('note-a', sub.id);
    await renameNote(note.id, 'note-b');
    await saveNoteContent(note.id, 'hello');

    const tree = await readTree();
    expect(tree).toHaveLength(1);
    expect(tree[0].name).toBe('Root');
    expect(tree[0].children?.[0]?.name).toBe('Sub');
    expect(tree[0].children?.[0]?.children?.[0]?.name).toBe('note-b');
    expect(await readNoteContent(note.id)).toBe('hello');

    await deleteNote(note.id);
    expect(await readTree()).toHaveLength( 1 );


  });

  it('renames and deletes folders', async () => {
    const folder = await createFolder('F', null);
    await renameFolder(folder.id, 'G');
    expect((await readTree())[0].name).toBe('G');

    await deleteFolder(folder.id);
    expect(await readTree()).toHaveLength(0);
  });

  it('creates daily notes and lists by date', async () => {
    await createDailyNote('2026-02-24', 'seed');
    await createDailyNote('2026-02-25', 'again');
    const notes = await listDailyNotes();
    expect(notes).toHaveLength(2);
    expect(notes[0].date).toBe('2026-02-24');
    expect(notes[0].noteId).toBeTruthy();
    expect(notes[1].date).toBe('2026-02-25');
    expect(notes[1].noteId).toBeTruthy();
  });
});
