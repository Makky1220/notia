import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDatabase } from '../db/database';
import { getSyncMeta, listOutbox } from './sync-store';
import { createSyncEngine } from './sync-engine';

import type { PushResponse, SyncChange } from '@note-app/sync-contract';

// SyncEngine は BrowserWindow（broadcast）と auth クライアントに依存するため
// 実行環境では mock する。Auth はログイン済み前提で進める。
vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}));

vi.mock('../auth/auth-client', () => ({
  AUTH_BASE_URL: 'http://sync.test',
  getRequestCookie: () => 'session=test-cookie',
}));

function openDb(): DatabaseSync {
  return createDatabase(':memory:');
}

function makeNoteChange(
  id: string,
  seq: number,
  overrides: Partial<SyncChange['payload']> = {},
): SyncChange {
  return {
    seq,
    entity: 'note',
    id,
    payload: {
      id,
      folder_id: null,
      title: `note-${id}`,
      content: 'body',
      created_at: seq,
      updated_at: seq,
      deleted_at: null,
      ...overrides,
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** pull URL の since パラメータを抜き出す（URLSearchParams の互換用）。 */
function sinceOf(url: string): number {
  const match = /[?&]since=(\d+)/.exec(url);
  return match ? Number(match[1]) : 0;
}

describe('SyncEngine pull loop', () => {
  let db: DatabaseSync;
  let engine: ReturnType<typeof createSyncEngine>;

  beforeEach(() => {
    db = openDb();
    engine = createSyncEngine(db);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes('/api/sync/pull')) {
          return jsonResponse({ changes: [], nextSeq: sinceOf(url) });
        }
        return jsonResponse({ user: null });
      }),
    );
  });

  afterEach(() => {
    engine.dispose();
    db.close();
    vi.unstubAllGlobals();
  });

  it('applies a backlog larger than the 1000-window across multiple pulls', async () => {
    const since = Number(getSyncMeta(db, 'server_seq') ?? '0');
    const fetchMock = vi.mocked(fetch);

    // 1200 件 → 1000 件 + 200 件の 2 ページに分ける
    const page1 = Array.from({ length: 1000 }, (_, i) =>
      makeNoteChange(`n-${i}`, since + i + 1),
    );
    const page2 = Array.from({ length: 200 }, (_, i) =>
      makeNoteChange(`n2-${i}`, since + 1001 + i),
    );
    fetchMock.mockImplementation(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        if (url.includes('/api/sync/pull')) {
          const s = sinceOf(url);
          if (s === since) {
            return jsonResponse({ changes: page1, nextSeq: since + 1000 });
          }
          return jsonResponse({ changes: page2, nextSeq: since + 1200 });
        }
        return jsonResponse({ user: null });
      },
    );

    await engine.pull();

    // 全 1200 件が欠落なく適用される
    const applied = db
      .prepare(`SELECT COUNT(*) AS count FROM notes WHERE deleted_at IS NULL`)
      .get() as { count: number };
    expect(applied.count).toBe(1200);

    // カーソルは最後の nextSeq まで進む
    expect(getSyncMeta(db, 'server_seq')).toBe(String(since + 1200));

    // pull が 2 ページ + get-session の 3 リクエスト
    const pullCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/api/sync/pull'),
    );
    expect(pullCalls).toHaveLength(2);
  });

  it('performs a single pull when the backlog fits in the window', async () => {
    const fetchMock = vi.mocked(fetch);
    const since = 5;
    const page = Array.from({ length: 999 }, (_, i) =>
      makeNoteChange(`n-${i}`, since + i + 1),
    );
    fetchMock.mockImplementation(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        if (url.includes('/api/sync/pull')) {
          return jsonResponse({ changes: page, nextSeq: since + 999 });
        }
        return jsonResponse({ user: null });
      },
    );

    await engine.pull();

    const applied = db
      .prepare(`SELECT COUNT(*) AS count FROM notes WHERE deleted_at IS NULL`)
      .get() as { count: number };
    expect(applied.count).toBe(999);
    expect(getSyncMeta(db, 'server_seq')).toBe(String(since + 999));

    const pullCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/api/sync/pull'),
    );
    expect(pullCalls).toHaveLength(1);
  });

  it('stops looping when the server keeps returning a full page without advancing the cursor', async () => {
    const fetchMock = vi.mocked(fetch);
    const since = 0;
    // サーバーが常に 1000 件 + nextSeq 不変を返す異常系でも無限ループしない
    const page = Array.from({ length: 1000 }, (_, i) =>
      makeNoteChange(`n-${i}`, since + i + 1),
    );
    fetchMock.mockImplementation(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        if (url.includes('/api/sync/pull')) {
          return jsonResponse({ changes: page, nextSeq: 0 });
        }
        return jsonResponse({ user: null });
      },
    );

    await engine.pull();

    const pullCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/api/sync/pull'),
    );
    expect(pullCalls.length).toBeLessThanOrEqual(2);
  });
});

describe('SyncEngine push cursor', () => {
  let db: DatabaseSync;
  let engine: ReturnType<typeof createSyncEngine>;

  beforeEach(() => {
    db = openDb();
    engine = createSyncEngine(db);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes('/api/sync/push')) {
          const body: PushResponse = {
            accepted: 1,
            rejected: [],
            serverSeq: 0,
          };
          return jsonResponse(body);
        }
        return jsonResponse({ user: null });
      }),
    );
  });

  afterEach(() => {
    engine.dispose();
    db.close();
    vi.unstubAllGlobals();
  });

  it('does not advance the server cursor when push succeeds', async () => {
    const { createNote } = await import('../db/repositories');
    createNote(db, { title: 'to-push' });
    expect(listOutbox(db)).toHaveLength(1);

    const cursorBefore = 42;
    const { setSyncMeta } = await import('./sync-store');
    setSyncMeta(db, 'server_seq', String(cursorBefore));

    // サーバーは serverSeq を進めて返すが、クライアントはそれを
    // カーソルに反映してはならない（取りこぼしの実因の廃止）。
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        if (url.includes('/api/sync/push')) {
          const body: PushResponse = {
            accepted: 1,
            rejected: [],
            serverSeq: cursorBefore + 500,
          };
          return jsonResponse(body);
        }
        return jsonResponse({ user: null });
      },
    );

    // プライベートの push のみを実行する契機（notifyLocalChange の debounce 相当）
    const anyEngine = engine as unknown as {
      pushInternal(): Promise<void>;
    };
    await anyEngine.pushInternal();

    // push 成功で outbox は空になる
    expect(listOutbox(db)).toHaveLength(0);
    // カーソルは push 前後で不変
    expect(getSyncMeta(db, 'server_seq')).toBe(String(cursorBefore));
  });
});
