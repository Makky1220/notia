import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { InValue, TursoDb } from './db';
import { ensureSchema } from './schema';
import type { NoteRow, SettingsRow } from './schema';
import { pullChanges, pushChanges, type SyncSendRow } from './sync';

/**
 * 契約テスト: 実(HTTP 非依存)の @libsql/client を :memory: で起動し、
 * 本物の SQL に対して user_id 分離・LWW・since カーソル・tombstone を検証する。
 */
function makeDb(): TursoDb & { close(): void } {
  const client = createClient({ url: ':memory:' });
  const turso: TursoDb = {
    client: client as unknown as TursoDb['client'],
    kysely: undefined as never, // sync モジュールは run() のみ使用
    async run(sql: string, args: InValue[] = []) {
      const res = await client.execute({
        sql,
        args: args as unknown as InValue[],
      });
      return {
        rows: res.rows as unknown as Record<string, unknown>[],
        rowsAffected: res.rowsAffected,
        lastInsertRowid: res.lastInsertRowid,
      };
    },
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
});
