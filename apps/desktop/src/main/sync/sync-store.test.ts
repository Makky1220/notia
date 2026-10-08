import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { migrate, SCHEMA_VERSION } from '../db/schema';
import * as repo from '../db/repositories';
import {
  applyRemoteRow,
  clearOutbox,
  getSyncMeta,
  listNoteIdsByTag,
  listOutbox,
  LOCAL_SETTINGS_ID,
  localSettingsPayload,
  rowSnapshot,
  setSyncMeta,
  shouldApplyRemoteRow,
  sweepOrphanNoteTags,
} from './sync-store';
import { isSyncEntity, SYNC_ENTITIES } from '@note-app/sync-contract';
import type {
  SyncEntity,
  SyncNoteRow,
  SyncSettingsRow,
} from '@note-app/sync-contract';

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

  it('includes purged_at for purged notes and their note_tags', () => {
    const note = repo.createNote(db, { title: 'gone' });
    const tag = repo.createTag(db, 'work');
    repo.setNoteTags(db, note.id, [tag.id]);
    repo.deleteNote(db, note.id);
    repo.purgeNote(db, note.id);

    const snap = rowSnapshot(db, 'note', note.id) as SyncNoteRow;
    expect(snap.purged_at).not.toBeNull();

    const linkId = `${note.id}:${tag.id}`;
    const linkSnap = rowSnapshot(db, 'note_tag', linkId);
    expect(linkSnap).not.toBeNull();
    expect(
      (linkSnap as { purged_at: number | null }).purged_at,
    ).not.toBeNull();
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

  it('physically deletes a note when a purged row arrives (plus its tags)', () => {
    const note = repo.createNote(db, { title: 'victim' });
    const tag = repo.createTag(db, 'work');
    repo.setNoteTags(db, note.id, [tag.id]);
    const outboxBefore = listOutbox(db).length;

    const purged = makeNote({
      id: note.id,
      title: 'victim',
      updated_at: Date.now() + 100,
      deleted_at: Date.now(),
      purged_at: Date.now() + 100,
    });
    applyRemoteRow(db, 'note', purged);

    // 物理削除されて完全に見えなくなる
    expect(repo.getNote(db, note.id)).toBeNull();
    expect(
      db
        .prepare(`SELECT COUNT(*) AS count FROM notes WHERE id = ?`)
        .get(note.id) as { count: number },
    ).toMatchObject({ count: 0 });
    // 紐づく note_tags も消える
    expect(repo.getNoteTags(db, note.id)).toHaveLength(0);
    // pull 適用は outbox を増やさない
    expect(listOutbox(db)).toHaveLength(outboxBefore);
  });

  it('physically deletes a note_tag when a purged link arrives', () => {
    const note = repo.createNote(db, { title: 'n' });
    const tag = repo.createTag(db, 'work');
    repo.setNoteTags(db, note.id, [tag.id]);
    const linkId = `${note.id}:${tag.id}`;

    applyRemoteRow(db, 'note_tag', {
      id: linkId,
      note_id: note.id,
      tag_id: tag.id,
      created_at: 10,
      updated_at: 30,
      deleted_at: 30,
      purged_at: 40,
    });

    expect(repo.getNoteTags(db, note.id)).toHaveLength(0);
    expect(
      db
        .prepare(`SELECT COUNT(*) AS count FROM note_tags WHERE id = ?`)
        .get(linkId) as { count: number },
    ).toMatchObject({ count: 0 });
    // ノート本体は残る（リンクだけの purge）
    expect(repo.getNote(db, note.id)).not.toBeNull();
  });

  it('keeps non-purged remote rows without wiping purged_at', () => {
    applyRemoteRow(
      db,
      'note',
      makeNote({ id: 'kept', title: 'kept', updated_at: 300 }),
    );
    const row = db
      .prepare(
        `SELECT purged_at FROM notes WHERE id = 'kept'`,
      )
      .get() as { purged_at: null };
    expect(row.purged_at).toBeNull();
  });
});

describe('sweepOrphanNoteTags', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('removes links whose note is gone or purged, keeping intact ones', () => {
    const survivor = repo.createNote(db, { title: 'survivor' });
    const gone = repo.createNote(db, { title: 'gone' });
    const tag = repo.createTag(db, 'work');
    repo.setNoteTags(db, survivor.id, [tag.id]);
    repo.setNoteTags(db, gone.id, [tag.id]);

    // gone を物理削除（purge 相当: 外部からの purged 適用ではなく直接 DELETE）
    db.prepare(`DELETE FROM notes WHERE id = ?`).run(gone.id);
    repo.setNoteTags(db, gone.id, []); // リンクは DELETE 後の orphan

    const removed = sweepOrphanNoteTags(db);
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(repo.getNoteTags(db, survivor.id).map((t) => t.id)).toEqual([
      tag.id,
    ]);
    expect(repo.getNoteTags(db, gone.id)).toHaveLength(0);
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

describe('tag sync rows', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  it('snapshots tag and note_tag rows in snake_case', () => {
    const note = repo.createNote(db, { title: 't' });
    const tag = repo.createTag(db, 'work');
    repo.setNoteTags(db, note.id, [tag.id]);

    expect(rowSnapshot(db, 'tag', tag.id)).toMatchObject({
      id: tag.id,
      name: 'work',
      deleted_at: null,
    });

    const linkId = `${note.id}:${tag.id}`;
    expect(rowSnapshot(db, 'note_tag', linkId)).toMatchObject({
      id: linkId,
      note_id: note.id,
      tag_id: tag.id,
      deleted_at: null,
    });
    expect(rowSnapshot(db, 'note_tag', 'no-such-link')).toBeNull();
  });

  it('applies remote tag rows including tombstones', () => {
    applyRemoteRow(db, 'tag', {
      id: 'tag-remote',
      name: 'urgent',
      created_at: 10,
      updated_at: 20,
      deleted_at: null,
    });
    expect(repo.getTag(db, 'tag-remote')?.name).toBe('urgent');
    expect(listOutbox(db)).toEqual([]);

    applyRemoteRow(db, 'tag', {
      id: 'tag-remote',
      name: 'urgent',
      created_at: 10,
      updated_at: 30,
      deleted_at: 30,
    });
    expect(repo.getTag(db, 'tag-remote')).toBeNull();
    expect(repo.listTags(db)).toHaveLength(0);
  });

  it('lists the notes linked to a tag so tag renames can refresh their chips', () => {
    const tagged = repo.createNote(db, { title: 'tagged' });
    const other = repo.createNote(db, { title: 'other' });
    const work = repo.createTag(db, 'work');
    repo.setNoteTags(db, tagged.id, [work.id]);

    expect(listNoteIdsByTag(db, work.id)).toEqual([tagged.id]);
    expect(listNoteIdsByTag(db, 'no-such-tag')).toEqual([]);

    // 別タグを付けても混ざらないこと
    const home = repo.createTag(db, 'home');
    repo.setNoteTags(db, other.id, [home.id]);
    expect(listNoteIdsByTag(db, work.id)).toEqual([tagged.id]);
  });

  it('applies remote note_tag rows and detaches on tombstone', () => {
    const note = repo.createNote(db, { title: 't' });
    const tag = repo.createTag(db, 'work');
    const linkId = `${note.id}:${tag.id}`;

    applyRemoteRow(db, 'note_tag', {
      id: linkId,
      note_id: note.id,
      tag_id: tag.id,
      created_at: 10,
      updated_at: 20,
      deleted_at: null,
    });
    expect(repo.getNoteTags(db, note.id).map((t) => t.id)).toEqual([tag.id]);

    applyRemoteRow(db, 'note_tag', {
      id: linkId,
      note_id: note.id,
      tag_id: tag.id,
      created_at: 10,
      updated_at: 30,
      deleted_at: 30,
    });
    expect(repo.getNoteTags(db, note.id)).toHaveLength(0);
  });

  it('guards tag and note_tag rows with the same LWW rule', () => {
    const note = repo.createNote(db, { title: 't' });
    const tag = repo.createTag(db, 'work');
    const linkId = `${note.id}:${tag.id}`;

    const staleTag = {
      id: tag.id,
      name: 'stale',
      created_at: 1,
      updated_at: tag.updatedAt - 1,
      deleted_at: null,
    };
    expect(shouldApplyRemoteRow(db, 'tag', staleTag)).toBe(false);
    expect(
      shouldApplyRemoteRow(db, 'tag', {
        ...staleTag,
        updated_at: Date.now() + 1,
      }),
    ).toBe(true);

    repo.setNoteTags(db, note.id, [tag.id]);
    const localLink = rowSnapshot(db, 'note_tag', linkId);
    expect(localLink).not.toBeNull();
    expect(
      shouldApplyRemoteRow(db, 'note_tag', {
        id: linkId,
        note_id: note.id,
        tag_id: tag.id,
        created_at: 1,
        updated_at: 1,
        deleted_at: null,
      }),
    ).toBe(false);
  });
});

describe('unknown entity handling', () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = setupDb();
  });
  afterEach(() => {
    db.close();
  });

  // 未知 entity が settings に落ち込むのを防ぐ回帰テスト。
  // 過去の実装は末尾の暗黙 else が settings 扱いしていた。
  it('rejects an unknown entity instead of writing it to settings', () => {
    const bogus = 'workspace' as SyncEntity;

    expect(() => rowSnapshot(db, bogus, 'x')).toThrow(/unknown sync entity/);
    expect(() => applyRemoteRow(db, bogus, makeNote())).toThrow(
      /unknown sync entity/,
    );
    expect(() => shouldApplyRemoteRow(db, bogus, makeNote())).toThrow(
      /unknown sync entity/,
    );

    // ローカル設定行は無傷であること
    repo.storeSettings(db, { themeId: 'nord' });
    expect(localSettingsPayload(db)).toMatchObject({ themeId: 'nord' });
  });

  // 新しい Worker が先にデプロイされると、古いクライアントは知らない
  // entity を pull する。throw すると nextSeq が進まず同じ change を
  // 引き続けてしまうため、runtime ガードで skip できる必要がある。
  it('isSyncEntity recognises known entities and rejects future ones', () => {
    for (const entity of SYNC_ENTITIES) {
      expect(isSyncEntity(entity)).toBe(true);
    }
    expect(isSyncEntity('workspace')).toBe(false);
    expect(isSyncEntity(null)).toBe(false);
    expect(isSyncEntity(42)).toBe(false);
  });
});
