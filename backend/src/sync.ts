import { Hono } from 'hono';

import type { Auth } from './auth';
import type { TursoDb } from './db';
import type { Env } from './env';
import type {
  FolderRow,
  NoteRow,
  NoteTagRow,
  SettingsRow,
  SyncChange,
  SyncEntityRow,
  TagRow,
} from './schema';

export interface SyncBindings {
  Bindings: Env;
  Variables: {
    db: TursoDb;
    auth: Auth;
  };
}

export type Entity = 'note' | 'folder' | 'settings' | 'tag' | 'note_tag';

export interface SyncSendRow {
  entity: Entity;
  row: SyncEntityRow;
}

export interface PushResponse {
  accepted: number;
  rejected: SyncSendRow[];
  serverSeq: number;
}

export interface PullResponse {
  changes: SyncChange[];
  nextSeq: number;
}

/**
 * LWW（Last-Write-Wins）判定。
 * 受信行の updated_at が既存行以上なら受信側が勝つ。
 * 同一時刻は push 側（incoming）勝ちで安定させる。
 */
export function lwwOursWins<T extends { updated_at: number }>(
  incoming: T,
  existing: T | null,
): boolean {
  return !existing || incoming.updated_at >= existing.updated_at;
}

const TABLE_BY_ENTITY: Record<Entity, string> = {
  note: 'notes',
  folder: 'folders',
  settings: 'settings',
  tag: 'tags',
  note_tag: 'note_tags',
};

const KNOWN_ENTITIES: readonly Entity[] = [
  'note',
  'folder',
  'settings',
  'tag',
  'note_tag',
];

/** 未知 entity の到達点。黙って drop するとクライアントが outbox を消してデータ損失になるため明示的に落とす。 */
function unknownEntity(entity: never): never {
  throw new Error(`unknown sync entity: ${String(entity)}`);
}

/** デプロイ順序の不整合（古い Worker / 新しいクライアント）で起きる协议エラー。 */
export class UnknownEntityError extends Error {
  readonly entity: string;
  constructor(entity: string) {
    super(`unknown sync entity: ${entity}`);
    this.name = 'UnknownEntityError';
    this.entity = entity;
  }
}

function isValidRow(send: SyncSendRow): boolean {
  if (!send || typeof send !== 'object') return false;
  const row = send.row;
  if (!row || typeof row.id !== 'string') return false;
  if (typeof row.updated_at !== 'number') return false;
  return KNOWN_ENTITIES.includes(send.entity);
}

/** 行単体の妥当性。entity ごとに必須フィールドを検証する。 */
function hasRequiredFields(entity: Entity, row: SyncEntityRow): boolean {
  switch (entity) {
    case 'note':
      return typeof (row as NoteRow).title === 'string';
    case 'folder':
      return typeof (row as FolderRow).name === 'string';
    case 'settings':
      return typeof (row as SettingsRow).data === 'string';
    case 'tag':
      return typeof (row as TagRow).name === 'string';
    case 'note_tag': {
      const r = row as NoteTagRow;
      return typeof r.note_id === 'string' && typeof r.tag_id === 'string';
    }
    default:
      return unknownEntity(entity);
  }
}

function toNote(raw: Record<string, unknown>): NoteRow {
  return {
    id: String(raw.id),
    folder_id: raw.folder_id == null ? null : String(raw.folder_id),
    title: raw.title == null ? '' : String(raw.title),
    content: raw.content == null ? '' : String(raw.content),
    created_at: Number(raw.created_at),
    updated_at: Number(raw.updated_at),
    deleted_at: raw.deleted_at == null ? null : Number(raw.deleted_at),
  };
}
function toFolder(raw: Record<string, unknown>): FolderRow {
  return {
    id: String(raw.id),
    name: raw.name == null ? '' : String(raw.name),
    parent_id: raw.parent_id == null ? null : String(raw.parent_id),
    created_at: Number(raw.created_at),
    updated_at: Number(raw.updated_at),
    deleted_at: raw.deleted_at == null ? null : Number(raw.deleted_at),
  };
}
function toSettings(raw: Record<string, unknown>): SettingsRow {
  return {
    id: String(raw.id),
    data: raw.data == null ? '{}' : String(raw.data),
    created_at: Number(raw.created_at),
    updated_at: Number(raw.updated_at),
    deleted_at: raw.deleted_at == null ? null : Number(raw.deleted_at),
  };
}

function toTag(raw: Record<string, unknown>): TagRow {
  return {
    id: String(raw.id),
    name: raw.name == null ? '' : String(raw.name),
    created_at: Number(raw.created_at),
    updated_at: Number(raw.updated_at),
    deleted_at: raw.deleted_at == null ? null : Number(raw.deleted_at),
  };
}
function toNoteTag(raw: Record<string, unknown>): NoteTagRow {
  return {
    id: String(raw.id),
    note_id: raw.note_id == null ? '' : String(raw.note_id),
    tag_id: raw.tag_id == null ? '' : String(raw.tag_id),
    created_at: Number(raw.created_at),
    updated_at: Number(raw.updated_at),
    deleted_at: raw.deleted_at == null ? null : Number(raw.deleted_at),
  };
}

function rawToRow(entity: Entity, raw: Record<string, unknown>): SyncEntityRow {
  if (entity === 'note') return toNote(raw);
  if (entity === 'folder') return toFolder(raw);
  if (entity === 'tag') return toTag(raw);
  if (entity === 'note_tag') return toNoteTag(raw);
  if (entity === 'settings') return toSettings(raw);
  return unknownEntity(entity);
}

async function selectRow(
  db: TursoDb,
  entity: Entity,
  id: string,
  userId: string,
): Promise<SyncEntityRow | null> {
  const table = TABLE_BY_ENTITY[entity];
  const res = await db.run(
    `SELECT * FROM ${table} WHERE user_id = ? AND id = ? LIMIT 1`,
    [userId, id],
  );
  const raw = res.rows[0];
  return raw ? rawToRow(entity, raw) : null;
}

async function upsertRow(
  db: TursoDb,
  userId: string,
  entity: Entity,
  row: SyncEntityRow,
): Promise<void> {
  if (entity === 'note') {
    const r = row as NoteRow;
    await db.run(
      `INSERT INTO notes (id, user_id, folder_id, title, content, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         folder_id = excluded.folder_id,
         title = excluded.title,
         content = excluded.content,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at
       WHERE notes.user_id = excluded.user_id`,
      [
        r.id,
        userId,
        r.folder_id,
        r.title,
        r.content,
        r.created_at,
        r.updated_at,
        r.deleted_at,
      ],
    );
  } else if (entity === 'folder') {
    const r = row as FolderRow;
    await db.run(
      `INSERT INTO folders (id, user_id, name, parent_id, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         parent_id = excluded.parent_id,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at
       WHERE folders.user_id = excluded.user_id`,
      [
        r.id,
        userId,
        r.name,
        r.parent_id,
        r.created_at,
        r.updated_at,
        r.deleted_at,
      ],
    );
  } else if (entity === 'tag') {
    const r = row as TagRow;
    await db.run(
      `INSERT INTO tags (id, user_id, name, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at
       WHERE tags.user_id = excluded.user_id`,
      [r.id, userId, r.name, r.created_at, r.updated_at, r.deleted_at],
    );
  } else if (entity === 'note_tag') {
    const r = row as NoteTagRow;
    await db.run(
      `INSERT INTO note_tags (id, user_id, note_id, tag_id, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         note_id = excluded.note_id,
         tag_id = excluded.tag_id,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at
       WHERE note_tags.user_id = excluded.user_id`,
      [
        r.id,
        userId,
        r.note_id,
        r.tag_id,
        r.created_at,
        r.updated_at,
        r.deleted_at,
      ],
    );
  } else if (entity === 'settings') {
    const r = row as SettingsRow;
    await db.run(
      `INSERT INTO settings (id, user_id, data, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, id) DO UPDATE SET
         data = excluded.data,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at`,
      [r.id, userId, r.data, r.created_at, r.updated_at, r.deleted_at],
    );
  } else {
    return unknownEntity(entity);
  }
}

async function maxSeq(db: TursoDb, userId: string): Promise<number> {
  const res = await db.run(
    'SELECT seq FROM changes WHERE user_id = ? ORDER BY seq DESC LIMIT 1',
    [userId],
  );
  const row = res.rows[0];
  return row == null ? 0 : Number(row.seq);
}

/** push: 受信行を LWW でマージし、accept 時のみ変更ログに追記。reject 時はサーバー側の最新を返す。 */
export async function pushChanges(
  db: TursoDb,
  userId: string,
  rows: SyncSendRow[],
): Promise<PushResponse> {
  const rejected: SyncSendRow[] = [];
  let accepted = 0;

  for (const send of rows) {
    // 未知 entity は silent drop しない。outbox を保ったまま失敗させる。
    if (
      send &&
      typeof send === 'object' &&
      !KNOWN_ENTITIES.includes(send.entity)
    ) {
      throw new UnknownEntityError(String(send.entity));
    }
    if (!isValidRow(send)) continue; // 行形状の不備は従来どおりスキップ
    if (!hasRequiredFields(send.entity, send.row)) continue;
    // 分離保証: 他ユーザーが id を所有している行は受け付けない（内容も返さない）。
    // settings は PK (user_id, id) で構造的に分離済みのため対象外。
    if (send.entity !== 'settings') {
      const ownerRes = await db.run(
        `SELECT user_id FROM ${TABLE_BY_ENTITY[send.entity]} WHERE id = ? LIMIT 1`,
        [send.row.id],
      );
      const owner = ownerRes.rows[0]?.user_id;
      if (owner != null && String(owner) !== userId) continue;
    }
    const existing = await selectRow(db, send.entity, send.row.id, userId);
    if (lwwOursWins(send.row, existing)) {
      await upsertRow(db, userId, send.entity, send.row);
      await db.run(
        'INSERT INTO changes (user_id, entity, entity_id, payload) VALUES (?, ?, ?, ?)',
        [userId, send.entity, send.row.id, JSON.stringify(send.row)],
      );
      accepted += 1;
    } else if (existing) {
      rejected.push({ entity: send.entity, row: existing });
    }
  }

  return { accepted, rejected, serverSeq: await maxSeq(db, userId) };
}

/** pull: since より後の変更ログを時系列順に返す。 */
export async function pullChanges(
  db: TursoDb,
  userId: string,
  since: number,
): Promise<PullResponse> {
  const res = await db.run(
    `SELECT seq, entity, entity_id, payload FROM changes
     WHERE user_id = ? AND seq > ? ORDER BY seq ASC LIMIT 1000`,
    [userId, since],
  );
  const changes: SyncChange[] = res.rows.map((r) => ({
    seq: Number(r.seq),
    entity: r.entity as Entity,
    id: String(r.entity_id),
    payload: JSON.parse(String(r.payload)) as SyncEntityRow,
  }));
  const nextSeq = changes.length > 0 ? changes[changes.length - 1]!.seq : since;
  return { changes, nextSeq };
}

async function requireUserId(
  auth: Auth,
  headers: Headers,
): Promise<string | null> {
  const session = await auth.api.getSession({ headers });
  return session?.user?.id ?? null;
}

export function createSyncRouter(): Hono<SyncBindings> {
  const app = new Hono<SyncBindings>();

  app.get('/pull', async (c) => {
    const userId = await requireUserId(c.var.auth, c.req.raw.headers);
    if (!userId) return c.json({ error: 'unauthorized' }, 401);

    const rawSince = c.req.query('since');
    const since = Number(rawSince ?? 0);
    const safeSince =
      Number.isFinite(since) && since >= 0 ? Math.floor(since) : 0;
    return c.json(await pullChanges(c.var.db, userId, safeSince));
  });

  app.post('/push', async (c) => {
    const userId = await requireUserId(c.var.auth, c.req.raw.headers);
    if (!userId) return c.json({ error: 'unauthorized' }, 401);

    const body = (await c.req.json().catch(() => null)) as {
      rows?: SyncSendRow[];
    } | null;
    if (!body || !Array.isArray(body.rows)) {
      return c.json({ error: 'invalid body' }, 400);
    }
    try {
      return c.json(await pushChanges(c.var.db, userId, body.rows));
    } catch (error) {
      // 未知 entity は 400 で明示拒否する（クライアントは outbox を保持したまま
      // リトライでき、silent drop によるデータ損失を防ぐ）
      if (error instanceof UnknownEntityError) {
        return c.json({ error: 'unknown entity', entity: error.entity }, 400);
      }
      throw error;
    }
  });

  return app;
}
