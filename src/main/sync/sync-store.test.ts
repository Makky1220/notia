import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { migrate, SCHEMA_VERSION } from '../db/schema';
import * as repo from '../db/repositories';
import {
  applyRemoteRow,
  clearOutbox,
  getSyncMeta,
  listOutbox,
  LOCAL_SETTINGS_ID,
  localSettingsPayload,
  rowSnapshot,
  setSyncMeta,
  shouldApplyRemoteRow,
} from './sync-store';
import type { SyncNoteRow, SyncSettingsRow } from '#shared/sync-types';

function setupDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  migrate(db);
  return db;
}

function makeNote(overrides: Partial<SyncNoteRow> = {}): SyncNoteRow {
  return {
    id: 'note-remote-1',
    folder_id: null,
    title: 'remote note',
    content: '# remote',
    created_at: 1000,
    updated_at: 2000,
    deleted_at: null,
    ...overrides,
  };
}

describe('outbox (schema v3)', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('migrates to v3 and is idempotent', () => {
    const row = db.prepare('PRAGMA user_version').get() as {
      user_version: number;
    };
    expect(row.user_version).toBe(SCHEMA_VERSION);
    migrate(db); // 再適用しても安全
    expect(listOutbox(db)).toEqual([]);
  });

  it('enqueues a note on create and keeps a single dirty entry', () => {
    const note = repo.createNote(db, { title: 't', content: '' });
    repo.saveNoteContent(db, note.id, 'hello');
    repo.renameNote(db, note.id, 'renamed');
    const entries = listOutbox(db);
    expect(entries).toEqual([{ entity: 'note', entity_id: note.id }]);
  });

  it('enqueues folders (including cascade delete targets) and settings', () => {
    const folder = repo.createFolder(db, { name: 'f' });
    const note = repo.createNote(db, { title: 't', folderId: folder.id });
    const entries = listOutbox(db);
    expect(entries).toEqual([
      { entity: 'folder', entity_id: folder.id },
      { entity: 'note', entity_id: note.id },
    ]);
    repo.deleteFolder(db, folder.id);
    const afterDelete = listOutbox(db);
    expect(afterDelete).toHaveLength(2); // 同じエンティティは重複しない
    repo.storeSettings(db, { themeId: 'nord' });
    expect(listOutbox(db)).toEqual([
      { entity: 'folder', entity_id: folder.id },
      { entity: 'note', entity_id: note.id },
      { entity: 'settings', entity_id: LOCAL_SETTINGS_ID },
    ]);
  });

  it('clearOutbox removes only listed entries', () => {
    const a = repo.createNote(db, { title: 'a' });
    const b = repo.createNote(db, { title: 'b' });
    const entries = listOutbox(db);
    clearOutbox(
      db,
      entries.filter((e) => e.entity_id === a.id),
    );
    expect(listOutbox(db)).toEqual([{ entity: 'note', entity_id: b.id }]);
  });
});

describe('rowSnapshot', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('returns snake_case snapshots for notes and folders', () => {
    const folder = repo.createFolder(db, { name: 'f' });
    const note = repo.createNote(db, { title: 't', content: 'c' });
    expect(rowSnapshot(db, 'note', note.id)).toMatchObject({
      id: note.id,
      title: 't',
      content: 'c',
      folder_id: null,
      deleted_at: null,
    });
    expect(rowSnapshot(db, 'folder', folder.id)).toMatchObject({
      id: folder.id,
      name: 'f',
      parent_id: null,
      deleted_at: null,
    });
    expect(rowSnapshot(db, 'note', 'missing')).toBeNull();
  });

  it('returns the local settings row as id="local"', () => {
    repo.storeSettings(db, { themeId: 'nord' });
    const snap = rowSnapshot(db, 'settings', LOCAL_SETTINGS_ID);
    expect(snap).toMatchObject({ id: LOCAL_SETTINGS_ID, deleted_at: null });
    expect(localSettingsPayload(db)).toMatchObject({ themeId: 'nord' });
    // 設定行が未作成の DB では null
    const empty = setupDb();
    expect(rowSnapshot(empty, 'settings', LOCAL_SETTINGS_ID)).toBeNull();
    empty.close();
  });
});

describe('applyRemoteRow', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('inserts new rows without enqueueing (no echo)', () => {
    applyRemoteRow(db, 'note', makeNote());
    const note = repo.getNote(db, 'note-remote-1');
    expect(note).toMatchObject({ title: 'remote note', content: '# remote' });
    expect(listOutbox(db)).toEqual([]); // pull 適用は outbox に入れない
  });

  it('overwrites newer content and honors soft deletes', () => {
    // ローカル行は pull 適用（outbox 外）で作るのが前提
    applyRemoteRow(
      db,
      'note',
      makeNote({ id: 'local-note', title: 'local', updated_at: 500 }),
    );
    const newer = makeNote({
      id: 'local-note',
      title: 'server wins',
      content: 'server content',
      updated_at: 600,
    });
    applyRemoteRow(db, 'note', newer);
    const note = repo.getNote(db, 'local-note');
    expect(note).toMatchObject({ title: 'server wins' });

    const deleted = makeNote({
      id: 'local-note',
      deleted_at: 700,
      updated_at: 800,
    });
    applyRemoteRow(db, 'note', deleted);
    expect(repo.getNote(db, 'local-note')).toBeNull();
    expect(listOutbox(db)).toEqual([]); // pull 適用は outbox を増やさない
  });

  it('applies remote settings to the local row', () => {
    applyRemoteRow(db, 'settings', {
      id: LOCAL_SETTINGS_ID,
      data: JSON.stringify({ themeId: 'nord' }),
      created_at: 1,
      updated_at: 2,
      deleted_at: null,
    });
    const row: SyncSettingsRow = {
      id: LOCAL_SETTINGS_ID,
      data: JSON.stringify({ themeId: 'kanagawa' }),
      created_at: 1,
      updated_at: 3,
      deleted_at: null,
    };
    applyRemoteRow(db, 'settings', row);
    expect(localSettingsPayload(db)).toMatchObject({ themeId: 'kanagawa' });
    expect(listOutbox(db)).toEqual([]);
  });
});

describe('shouldApplyRemoteRow (pull-side LWW guard)', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('applies rows for entities that do not exist locally', () => {
    expect(shouldApplyRemoteRow(db, 'note', makeNote())).toBe(true);
  });

  it('only applies when the server row is not older than the local row', () => {
    const note = repo.createNote(db, { title: 'local' });
    const base = (updated_at: number): SyncNoteRow =>
      makeNote({ id: note.id, updated_at });
    expect(shouldApplyRemoteRow(db, 'note', base(Date.now() + 100))).toBe(true);
    expect(shouldApplyRemoteRow(db, 'note', base(Date.now() - 100))).toBe(
      false,
    );
    // 同時刻は冪等に適用（収束）
    expect(shouldApplyRemoteRow(db, 'note', base(note.updatedAt))).toBe(true);
  });

  it('guards folders and settings the same way', () => {
    const folder = repo.createFolder(db, { name: 'f' });
    expect(
      shouldApplyRemoteRow(db, 'folder', {
        id: folder.id,
        name: 'x',
        parent_id: null,
        created_at: 1,
        updated_at: folder.updatedAt - 1,
        deleted_at: null,
      }),
    ).toBe(false);
    const beforeSettings = Date.now();
    repo.storeSettings(db, {});
    expect(
      shouldApplyRemoteRow(db, 'settings', {
        id: LOCAL_SETTINGS_ID,
        data: '{}',
        created_at: 1,
        updated_at: Date.now() + 10,
        deleted_at: null,
      }),
    ).toBe(true);
    expect(beforeSettings).toBeLessThanOrEqual(Date.now());
  });
});

describe('sync_meta', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('roundtrips the server_seq cursor', () => {
    expect(getSyncMeta(db, 'server_seq')).toBeNull();
    setSyncMeta(db, 'server_seq', '42');
    setSyncMeta(db, 'server_seq', '43');
    expect(getSyncMeta(db, 'server_seq')).toBe('43');
  });
});
