import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { TursoDb } from './db';
import { schema } from './db/schema';
import { ensureSchema } from './schema';
import type {
  FolderRow,
  NoteRow,
  NoteTagRow,
  SettingsRow,
  TagRow,
} from './schema';
import { pullChanges, pushChanges, type SyncSendRow } from './sync';

/**
 * 契約テスト: 実(HTTP 非依存)の @libsql/client を :memory: で起動し、
 * 本物の SQL に対して user_id 分離・LWW・since カーソル・tombstone を検証する。
 */
function makeDb(): TursoDb & { close(): void } {
  const client = createClient({ url: ':memory:' });
  const turso: TursoDb = {
    client: client as unknown as TursoDb['client'],
    db: drizzle(client, { schema }),
  };
  return Object.assign(turso, { close: () => client.close() });
}

function note(
  id: string,
  updated_at: number,
  over: Partial<NoteRow> = {},
): SyncSendRow {
  return {
    entity: 'note',
    row: {
      id,
      folder_id: null,
      title: `title-${id}`,
      content: '',
      created_at: updated_at - 10,
      updated_at,
      deleted_at: null,
      ...over,
    },
  };
}

function settingsRow(
  data: string,
  updated_at: number,
  over: Partial<SettingsRow> = {},
): SyncSendRow {
  return {
    entity: 'settings',
    row: {
      id: 'local',
      data,
      created_at: updated_at - 10,
      updated_at,
      deleted_at: null,
      ...over,
    },
  };
}

function folder(
  id: string,
  updated_at: number,
  over: Partial<FolderRow> = {},
): SyncSendRow {
  return {
    entity: 'folder',
    row: {
      id,
      name: `folder-${id}`,
      parent_id: null,
      created_at: updated_at - 10,
      updated_at,
      deleted_at: null,
      ...over,
    },
  };
}

function tag(
  id: string,
  updated_at: number,
  over: Partial<TagRow> = {},
): SyncSendRow {
  return {
    entity: 'tag',
    row: {
      id,
      name: `tag-${id}`,
      created_at: updated_at - 10,
      updated_at,
      deleted_at: null,
      ...over,
    },
  };
}

function noteTag(
  id: string,
  noteId: string,
  tagId: string,
  updated_at: number,
  over: Partial<NoteTagRow> = {},
): SyncSendRow {
  return {
    entity: 'note_tag',
    row: {
      id,
      note_id: noteId,
      tag_id: tagId,
      created_at: updated_at - 10,
      updated_at,
      deleted_at: null,
      ...over,
    },
  };
}

describe('sync contract (real SQL on in-memory libsql)', () => {
  let db: ReturnType<typeof makeDb>;
  beforeEach(async () => {
    db = makeDb();
    await ensureSchema(db.client);
  });
  afterEach(() => {
    db.close();
  });

  it('splits pull by user_id (他ユーザーの変更が見えない)', async () => {
    const a = await pushChanges(db, 'user-a', [note('n1', 1000)]);
    expect(a.accepted).toBe(1);

    const bPull = await pullChanges(db, 'user-b', 0);
    expect(bPull.changes).toEqual([]);

    const aPull = await pullChanges(db, 'user-a', 0);
    expect(aPull.changes).toHaveLength(1);
    expect(aPull.changes[0]!.id).toBe('n1');
    expect(aPull.changes[0]!.entity).toBe('note');
    expect(aPull.nextSeq).toBe(1);
  });

  it('rejects a foreign id owned by another user without leaking content', async () => {
    await pushChanges(db, 'user-a', [note('n1', 1000)]);

    // user-b が同一 id を (より新しい updated_at で) 送っても受け付けない
    const bPush = await pushChanges(db, 'user-b', [note('n1', 2000)]);
    expect(bPush.accepted).toBe(0);
    expect(bPush.rejected).toEqual([]); // 他ユーザーのデータを返さない

    // user-a のデータは無傷
    const aPull = await pullChanges(db, 'user-a', 0);
    expect(aPull.changes).toHaveLength(1);
    const payload = aPull.changes[0]!.payload as NoteRow;
    expect(payload.title).toBe('title-n1');
    expect(payload.updated_at).toBe(1000);

    expect((await pullChanges(db, 'user-b', 0)).changes).toEqual([]);
  });

  it('LWW: 同一ユーザー内で新しい push は受け入れ、古い push は rejected で引き戻す', async () => {
    await pushChanges(db, 'user-a', [note('n1', 5000)]);

    const older = await pushChanges(db, 'user-a', [note('n1', 4900)]);
    expect(older.accepted).toBe(0);
    expect(older.rejected).toHaveLength(1);
    expect((older.rejected[0]!.row as NoteRow).updated_at).toBe(5000);

    const newer = await pushChanges(db, 'user-a', [note('n1', 5100)]);
    expect(newer.accepted).toBe(1);
    const pull = await pullChanges(db, 'user-a', 0);
    expect(pull.changes).toHaveLength(2); // reject は変更ログに残らない
    const last = pull.changes[pull.changes.length - 1]!;
    expect((last.payload as NoteRow).updated_at).toBe(5100);
    expect(pull.nextSeq).toBe(2);
  });

  it('tombstone (ソフトデリート) が同ユーザーの別端末へ pull で伝搬する', async () => {
    await pushChanges(db, 'user-a', [note('n1', 1000)]);
    await pushChanges(db, 'user-a', [note('n1', 2000, { deleted_at: 2000 })]);

    const pull = await pullChanges(db, 'user-a', 0);
    expect(pull.changes).toHaveLength(2);
    const last = pull.changes[pull.changes.length - 1]!.payload as NoteRow;
    expect(last.deleted_at).toBe(2000);
  });

  it('settings は user_id ごとに (id=local) を持ち、相互に見えない', async () => {
    await pushChanges(db, 'user-a', [
      settingsRow('{"themeId":"kanagawa"}', 100),
    ]);
    await pushChanges(db, 'user-b', [settingsRow('{"themeId":"nord"}', 200)]);

    const aPull = await pullChanges(db, 'user-a', 0);
    expect(aPull.changes).toHaveLength(1);
    expect((aPull.changes[0]!.payload as SettingsRow).data).toContain(
      'kanagawa',
    );

    const bPull = await pullChanges(db, 'user-b', 0);
    expect(bPull.changes).toHaveLength(1);
    expect((bPull.changes[0]!.payload as SettingsRow).data).toContain('nord');
  });

  it('since カーソルは増分のみ返し nextSeq を進める', async () => {
    await pushChanges(db, 'user-a', [note('n1', 1000), note('n2', 2000)]);
    const first = await pullChanges(db, 'user-a', 0);
    expect(first.changes).toHaveLength(2);
    expect(first.nextSeq).toBe(2);

    expect((await pullChanges(db, 'user-a', 2)).changes).toEqual([]);

    await pushChanges(db, 'user-a', [note('n3', 3000)]);
    const third = await pullChanges(db, 'user-a', 2);
    expect(third.changes).toHaveLength(1);
    expect(third.changes[0]!.id).toBe('n3');
    expect(third.nextSeq).toBe(3);
  });

  it('tag / note_tag を受け付けて pull で返せる', async () => {
    const res = await pushChanges(db, 'user-a', [
      tag('t1', 1000),
      noteTag('n1:t1', 'n1', 't1', 1100),
    ]);
    expect(res.accepted).toBe(2);

    const pulled = await pullChanges(db, 'user-a', 0);
    expect(pulled.changes.map((c) => c.entity).sort()).toEqual([
      'note_tag',
      'tag',
    ]);
    const link = pulled.changes.find((c) => c.entity === 'note_tag');
    expect(link?.payload).toMatchObject({ note_id: 'n1', tag_id: 't1' });
  });

  it('tag / note_tag も user_id で分離される', async () => {
    await pushChanges(db, 'user-a', [tag('t-shared', 1000)]);
    await pushChanges(db, 'user-b', [tag('t-b', 1000)]);

    const a = await pullChanges(db, 'user-a', 0);
    expect(a.changes.map((c) => c.id)).toEqual(['t-shared']);

    // 他ユーザーの tag id を push しても内容は返さず、accepted にも数えない
    const hijack = await pushChanges(db, 'user-b', [tag('t-shared', 2000)]);
    expect(hijack.accepted).toBe(0);
    const b = await pullChanges(db, 'user-b', 0);
    expect(b.changes.map((c) => c.id)).toEqual(['t-b']);
  });

  it('note_tag の複合 id が他ユーザーの行と衝突しても分離される', async () => {
    // 複合 id (`noteId:tagId`) は notes と同様に PRIMARY KEY なので、
    // 他ユーザーが同じ id を所有している場合は受け付けない。
    await pushChanges(db, 'user-a', [noteTag('n1:t1', 'n1', 't1', 1000)]);
    const cross = await pushChanges(db, 'user-b', [
      noteTag('n1:t1', 'n1', 't1', 2000),
    ]);
    expect(cross.accepted).toBe(0);
    expect(cross.rejected).toEqual([]);
    expect((await pullChanges(db, 'user-b', 0)).changes).toEqual([]);
    // user-a 側は影響を受けない
    expect((await pullChanges(db, 'user-a', 0)).changes).toHaveLength(1);
  });

  it('tag / note_tag でも LWW が（新←古で rejected + 引き戻し）', async () => {
    await pushChanges(db, 'user-a', [tag('t1', 2000)]);
    const stale = await pushChanges(db, 'user-a', [tag('t1', 1000)]);
    expect(stale.accepted).toBe(0);
    expect(stale.rejected).toHaveLength(1);
    expect(stale.rejected[0]!.row).toMatchObject({
      id: 't1',
      updated_at: 2000,
    });
  });

  it('tag / note_tag の tombstone が別端末へ伝搬する', async () => {
    await pushChanges(db, 'user-a', [
      tag('t1', 1000),
      noteTag('n1:t1', 'n1', 't1', 1000),
    ]);
    await pushChanges(db, 'user-a', [
      tag('t1', 2000, { deleted_at: 2000 }),
      noteTag('n1:t1', 'n1', 't1', 2000, { deleted_at: 2000 }),
    ]);

    const pulled = await pullChanges(db, 'user-a', 0);
    const latest = pulled.changes.filter((c) => c.entity === 'tag');
    expect(latest[latest.length - 1]!.payload).toMatchObject({
      deleted_at: 2000,
    });
  });

  it('未知 entity は silent drop せず明示的に拒否する', async () => {
    const bogus = {
      entity: 'workspace',
      row: { id: 'w1', updated_at: 1000 },
    } as unknown as SyncSendRow;

    await expect(pushChanges(db, 'user-a', [bogus])).rejects.toThrow(
      /unknown sync entity/,
    );
    // 変更ログに何も残らない（outbox を保ったまま失敗する）
    expect((await pullChanges(db, 'user-a', 0)).changes).toEqual([]);
  });

  it('必須フィールドを欠く行はスキップされる', async () => {
    const malformed = {
      entity: 'note_tag',
      row: { id: 'n1:t1', updated_at: 1000 },
    } as unknown as SyncSendRow;
    const res = await pushChanges(db, 'user-a', [malformed]);
    expect(res.accepted).toBe(0);
    expect((await pullChanges(db, 'user-a', 0)).changes).toEqual([]);
  });

  /**
   * wire 形式の契約テスト。
   *
   * `changes.payload` はクライアント（`src/shared/sync-types.ts`）が解釈する
   * JSON なので、**キーの集合が 1 つでも変わると既存クライアントが
   * 壊れる**。ORM を Kysely から drizzle へ移す前後で payload が同一であることを
   * キー集合で固定する。特に `user_id` を含めないことが重要（同期テーブルの
   * 所有者はリクエスト文脈でのみ確定するため、payload に含めると他者へ流れる）。
   */
  it('changes.payload は user_id を含まない snake_case 行の JSON である', async () => {
    await pushChanges(db, 'user-a', [
      note('n1', 1000),
      folder('f1', 1000),
      settingsRow('{}', 1000),
      tag('t1', 1000),
      noteTag('n1:t1', 'n1', 't1', 1000),
    ]);

    const stored = (await db.client.execute('SELECT payload FROM changes'))
      .rows as unknown as { payload: string }[];

    // 実 DB に保存された文字列そのものを検査する（pull 経由の変換で隠れないように）
    expect(
      stored.map((r) => Object.keys(JSON.parse(r.payload)).sort()),
    ).toEqual([
      [
        'content',
        'created_at',
        'deleted_at',
        'folder_id',
        'id',
        'title',
        'updated_at',
      ],
      ['created_at', 'deleted_at', 'id', 'name', 'parent_id', 'updated_at'],
      ['created_at', 'data', 'deleted_at', 'id', 'updated_at'],
      ['created_at', 'deleted_at', 'id', 'name', 'updated_at'],
      ['created_at', 'deleted_at', 'id', 'note_id', 'tag_id', 'updated_at'],
    ]);
    for (const row of stored) {
      expect(Object.keys(JSON.parse(row.payload))).not.toContain('user_id');
    }

    // pull 側の payload も保存値と一致すること
    const pull = await pullChanges(db, 'user-a', 0);
    expect(pull.changes.map((c) => c.payload)).toEqual(
      stored.map((r) => JSON.parse(r.payload)),
    );

    // rejected 応答の行は **DB から読んだ値** なので、ここだけ選択列の実装に依存する。
    // `user_id` が選択に混ざると他ユーザーの所有者がクライアントへ漏れる。
    const stale = await pushChanges(db, 'user-a', [note('n1', 500)]);
    expect(stale.rejected).toHaveLength(1);
    const rejectedRow = stale.rejected[0]!.row as unknown as Record<
      string,
      unknown
    >;
    expect(Object.keys(rejectedRow).sort()).toEqual([
      'content',
      'created_at',
      'deleted_at',
      'folder_id',
      'id',
      'title',
      'updated_at',
    ]);
    expect(rejectedRow).not.toHaveProperty('user_id');
  });
});
