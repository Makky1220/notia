import { and, asc, desc, eq, gt, getTableColumns, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';

import type { Auth } from './auth';
import type { TursoDb } from './db';
import {
  changes,
  folders,
  notes,
  note_tags,
  purged,
  settings,
  tags,
} from './db/schema';
import type { Env } from './env';
import type {
  FolderRow,
  NoteRow,
  NoteTagRow,
  SettingsRow,
  SyncChange,
  SyncEntity,
  SyncEntityRow,
  SyncSendRow,
  TagRow,
  PushResponse,
  PullResponse,
} from './schema';
import { SYNC_ENTITIES } from './schema';

export type Entity = SyncEntity;
export type { SyncSendRow, PushResponse, PullResponse };

export interface SyncBindings {
  Bindings: Env;
  Variables: {
    db: TursoDb;
    auth: Auth;
  };
}

/**
 * LWW（Last-Write-Wins）判定。
 * 受信行の updated_at が既存行以上なら受信側が勝つ。
 * 同一時刻は push 側（incoming）勝ちで安定させる。
 *
 * note / note_tag の `purged_at` には「purged 優先」ルールを適用する:
 * - 既存行が purged なら、purged でない行（古い端末の復活試行）はタイムスタンプに関わらず
 *   purged 側が勝つ。物理削除後は `purged` ledger が同じ役割を担う。
 * - 受信行が purged なら、完全削除の意思を尊重して受領する（既存が新しい live 行でも
 *   purged が勝つ）。purge が最初の push で必ずサーバーへ届くようにする。
 * - 既存・受信がともに purged のときは `purged_at` の単調性を守る（受信が同じか以後の
 *   時刻を持つ場合のみ受領する）。背後の日時を持った再 push で purge 時刻が後退して
 *   retention 起点がずれないようにする。
 */
export function lwwOursWins<T extends { updated_at: number }>(
  incoming: T,
  existing: T | null,
): boolean {
  const incomingPurged = (incoming as { purged_at?: number | null }).purged_at;
  const existingPurged =
    (existing as { purged_at?: number | null } | null)?.purged_at ?? null;
  if (existingPurged != null)
    return incomingPurged != null && incomingPurged >= existingPurged;
  if (incomingPurged != null) return true;
  return !existing || incoming.updated_at >= existing.updated_at;
}

const KNOWN_ENTITIES: readonly SyncEntity[] = SYNC_ENTITIES;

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

/**
 * 同期テーブルの選択列から `user_id` を落とす。
 *
 * `changes.payload` の wire 形式は「user_id を含まない snake_case の行」の
 * `JSON.stringify` なので、`user_id` を選ばないとクライアント側の
 * `SyncEntityRow` と構造がずれてくる。返り値の型も自動的に
 * `Omit<T, 'user_id'>` になるため、`NoteRow` 等と型レベルで一致する。
 */
/**
 * Normalise a missing key on a nullable column to an explicit `null`.
 *
 * The previous raw-SQL implementation bound every column one by one, so a request
 * row without the key made `@libsql/client` throw
 * `undefined cannot be passed as argument to the database`. That was a loud
 * failure: the push returned 500 and the client retried with a correct payload.
 *
 * drizzle's `onConflictDoUpdate` behaves differently. `mapUpdateSet` in
 * `drizzle-orm/utils.js` filters entries with `value !== undefined`, so a column
 * whose key is absent is dropped from the `DO UPDATE SET` list entirely and the
 * existing value survives. The update then applies *partially and silently*:
 * a tombstone can never be cleared, a `folder_id` / `parent_id` can never be
 * unlinked. That is strictly worse than the old behaviour, so the boundary
 * coerces to `null` and both paths mean the same thing: "key absent == NULL".
 */
function nullable<T>(value: T | undefined): T | null {
  return value === undefined ? null : value;
}

function rowColumns<T extends Record<string, unknown>>(
  columns: T,
): Omit<T, 'user_id'> {
  const { user_id: _userId, ...rest } = columns;
  return rest;
}

type Db = TursoDb['db'];

/**
 * entity ごとのデータアクセスを 1 箇所に集約する。
 *
 * 以前はテーブル名を文字列で組み立てた生 SQL + 5 分岐の upsert だったが、
 * drizzle ではテーブルとクエリビルダが型で結ばれるため、分岐の型安全性は
 * 自然に担保され、値の変換（`Number()` / `String()`）も不要になる。
 * 各 entity のクロージャが自前の型を保持するため、判別共用体を経由しない。
 */
interface EntityStore {
  /** `user_id` と `id` で 1 行取得。無ければ null。 */
  find(db: Db, userId: string, id: string): Promise<SyncEntityRow | null>;
  /** 主キーで upsert。`user_id` は呼び出し側の値で上書きされない。 */
  upsert(db: Db, userId: string, row: SyncEntityRow): Promise<void>;
  /** `id` だけで所有者を調べる（分離保証用）。無ければ null。 */
  ownerOf(db: Db, id: string): Promise<string | null>;
}

const noteColumns = rowColumns(getTableColumns(notes));
const folderColumns = rowColumns(getTableColumns(folders));
const settingsColumns = rowColumns(getTableColumns(settings));
const tagColumns = rowColumns(getTableColumns(tags));
const noteTagColumns = rowColumns(getTableColumns(note_tags));

const STORES: Record<Entity, EntityStore> = {
  /**
   * entity ごとのデータアクセス。
   *
   * upsert の `where: sql\`...user_id = excluded.user_id\`` は
   * `ON CONFLICT ... DO UPDATE ... WHERE <table>.user_id = excluded.user_id` に相当し、
   * 他ユーザーが所有する行を上書きしない二重防御になっている（`excluded.user_id` は
   * 今回の insert 値、つまり呼び出し側の `userId`）。
   * 上の `ownerOf` による事前チェックと合わせて保証が重複するが、insert 経路が
   * 将来増えても同じ保護が効くように残す。
   */
  note: {
    async find(db, userId, id) {
      const rows = await db
        .select(noteColumns)
        .from(notes)
        .where(and(eq(notes.user_id, userId), eq(notes.id, id)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsert(db, userId, row) {
      const r = row as NoteRow;
      await db
        .insert(notes)
        .values({
          id: r.id,
          user_id: userId,
          folder_id: nullable(r.folder_id),
          title: r.title,
          content: r.content,
          created_at: r.created_at,
          updated_at: r.updated_at,
          deleted_at: nullable(r.deleted_at),
          purged_at: nullable(r.purged_at),
        })
        .onConflictDoUpdate({
          target: notes.id,
          set: {
            folder_id: nullable(r.folder_id),
            title: r.title,
            content: r.content,
            created_at: r.created_at,
            updated_at: r.updated_at,
            deleted_at: nullable(r.deleted_at),
            purged_at: nullable(r.purged_at),
          },
          where: sql`${notes.user_id} = excluded.user_id`,
        });
    },
    async ownerOf(db, id) {
      const rows = await db
        .select({ user_id: notes.user_id })
        .from(notes)
        .where(eq(notes.id, id))
        .limit(1);
      return rows[0]?.user_id ?? null;
    },
  },

  folder: {
    async find(db, userId, id) {
      const rows = await db
        .select(folderColumns)
        .from(folders)
        .where(and(eq(folders.user_id, userId), eq(folders.id, id)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsert(db, userId, row) {
      const r = row as FolderRow;
      await db
        .insert(folders)
        .values({
          id: r.id,
          user_id: userId,
          name: r.name,
          parent_id: nullable(r.parent_id),
          created_at: r.created_at,
          updated_at: r.updated_at,
          deleted_at: nullable(r.deleted_at),
        })
        .onConflictDoUpdate({
          target: folders.id,
          set: {
            name: r.name,
            parent_id: nullable(r.parent_id),
            created_at: r.created_at,
            updated_at: r.updated_at,
            deleted_at: nullable(r.deleted_at),
          },
          where: sql`${folders.user_id} = excluded.user_id`,
        });
    },
    async ownerOf(db, id) {
      const rows = await db
        .select({ user_id: folders.user_id })
        .from(folders)
        .where(eq(folders.id, id))
        .limit(1);
      return rows[0]?.user_id ?? null;
    },
  },

  tag: {
    async find(db, userId, id) {
      const rows = await db
        .select(tagColumns)
        .from(tags)
        .where(and(eq(tags.user_id, userId), eq(tags.id, id)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsert(db, userId, row) {
      const r = row as TagRow;
      await db
        .insert(tags)
        .values({
          id: r.id,
          user_id: userId,
          name: r.name,
          created_at: r.created_at,
          updated_at: r.updated_at,
          deleted_at: nullable(r.deleted_at),
        })
        .onConflictDoUpdate({
          target: tags.id,
          set: {
            name: r.name,
            created_at: r.created_at,
            updated_at: r.updated_at,
            deleted_at: nullable(r.deleted_at),
          },
          where: sql`${tags.user_id} = excluded.user_id`,
        });
    },
    async ownerOf(db, id) {
      const rows = await db
        .select({ user_id: tags.user_id })
        .from(tags)
        .where(eq(tags.id, id))
        .limit(1);
      return rows[0]?.user_id ?? null;
    },
  },

  note_tag: {
    async find(db, userId, id) {
      const rows = await db
        .select(noteTagColumns)
        .from(note_tags)
        .where(and(eq(note_tags.user_id, userId), eq(note_tags.id, id)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsert(db, userId, row) {
      const r = row as NoteTagRow;
      await db
        .insert(note_tags)
        .values({
          id: r.id,
          user_id: userId,
          note_id: r.note_id,
          tag_id: r.tag_id,
          created_at: r.created_at,
          updated_at: r.updated_at,
          deleted_at: nullable(r.deleted_at),
          purged_at: nullable(r.purged_at),
        })
        .onConflictDoUpdate({
          target: note_tags.id,
          set: {
            note_id: r.note_id,
            tag_id: r.tag_id,
            created_at: r.created_at,
            updated_at: r.updated_at,
            deleted_at: nullable(r.deleted_at),
            purged_at: nullable(r.purged_at),
          },
          where: sql`${note_tags.user_id} = excluded.user_id`,
        });
    },
    async ownerOf(db, id) {
      const rows = await db
        .select({ user_id: note_tags.user_id })
        .from(note_tags)
        .where(eq(note_tags.id, id))
        .limit(1);
      return rows[0]?.user_id ?? null;
    },
  },

  /**
   * settings は PK が `(user_id, id)` のため、他ユーザーの行と衝突し得ない。
   * そのため所有者の事前チェックも upsert の `WHERE` ガードも不要になる。
   */
  settings: {
    async find(db, userId, id) {
      const rows = await db
        .select(settingsColumns)
        .from(settings)
        .where(and(eq(settings.user_id, userId), eq(settings.id, id)))
        .limit(1);
      return rows[0] ?? null;
    },
    async upsert(db, userId, row) {
      const r = row as SettingsRow;
      await db
        .insert(settings)
        .values({
          id: r.id,
          user_id: userId,
          data: r.data,
          created_at: r.created_at,
          updated_at: r.updated_at,
          deleted_at: nullable(r.deleted_at),
        })
        .onConflictDoUpdate({
          target: [settings.user_id, settings.id],
          set: {
            data: r.data,
            created_at: r.created_at,
            updated_at: r.updated_at,
            deleted_at: nullable(r.deleted_at),
          },
        });
    },
    async ownerOf() {
      return null;
    },
  },
};

function storeFor(entity: Entity): EntityStore {
  return STORES[entity] ?? unknownEntity(entity as never);
}

/** purge が可能な entity（契約型には全 entity が持つが、現状 note / note_tag のみ扱う）。 */
const PURGED_ENTITIES: readonly Entity[] = ['note', 'note_tag'];

/**
 * 完全削除の復活防止 ledger。purged 済み id へ「purged でない行」を再 push しようとする
 * 古い端末を拒否するための記録。物理削除後も行は残る。
 */
async function findPurged(
  db: Db,
  userId: string,
  entity: Entity,
  entity_id: string,
): Promise<{ purged_at: number } | null> {
  const rows = await db
    .select({ purged_at: purged.purged_at })
    .from(purged)
    .where(
      and(
        eq(purged.user_id, userId),
        eq(purged.entity, entity),
        eq(purged.entity_id, entity_id),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** purge の受領（または再受領）を ledger に記録する。 */
async function upsertPurged(
  db: Db,
  userId: string,
  entity: Entity,
  entity_id: string,
  purged_at: number,
): Promise<void> {
  await db
    .insert(purged)
    .values({ user_id: userId, entity, entity_id, purged_at })
    .onConflictDoUpdate({
      target: [purged.user_id, purged.entity, purged.entity_id],
      set: { purged_at },
    });
}

async function maxSeq(db: Db, userId: string): Promise<number> {
  const rows = await db
    .select({ seq: changes.seq })
    .from(changes)
    .where(eq(changes.user_id, userId))
    .orderBy(desc(changes.seq))
    .limit(1);
  return rows[0]?.seq ?? 0;
}

/** push: 受信行を LWW でマージし、accept 時のみ変更ログに追記。reject 時はサーバー側の最新を返す。 */
export async function pushChanges(
  turso: TursoDb,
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

    const store = storeFor(send.entity);
    // 分離保証: 他ユーザーが id を所有している行は受け付けない（内容も返さない）。
    if (send.entity !== 'settings') {
      const owner = await store.ownerOf(turso.db, send.row.id);
      if (owner !== null && owner !== userId) continue;
    }

    const rowPurgedAt =
      (send.row as { purged_at?: number | null }).purged_at ?? null;

    // 復活防止: purged ledger に載っている id へ「purged でない行」を再 push されたら
    // 受け取らない（silent skip）。クライアントは push 成功で outbox を消費し、
    // 真実は次回 pull の purged change / rejected 行で収束する。
    if (
      PURGED_ENTITIES.includes(send.entity) &&
      (await findPurged(turso.db, userId, send.entity, send.row.id))
    ) {
      if (rowPurgedAt == null) continue;
      // purged 行の再送は通常の LWW 経路で冪等に upsert・ledger を再 upsert する。
    }

    const existing = await store.find(turso.db, userId, send.row.id);
    if (lwwOursWins(send.row, existing)) {
      await store.upsert(turso.db, userId, send.row);
      // 完全削除の受領を ledger に記録し、物理削除後もこの id の再 push を拒否する。
      if (rowPurgedAt != null && PURGED_ENTITIES.includes(send.entity)) {
        await upsertPurged(
          turso.db,
          userId,
          send.entity,
          send.row.id,
          rowPurgedAt,
        );
      }
      // payload は従来どおり送信行のそのままの JSON（snake_case・user_id なし）。
      // created_at は SQL 側の既定値 `(unixepoch() * 1000)` に任せる。
      await turso.db.insert(changes).values({
        user_id: userId,
        entity: send.entity,
        entity_id: send.row.id,
        payload: JSON.stringify(send.row),
      });
      accepted += 1;
    } else if (existing) {
      rejected.push({ entity: send.entity, row: existing });
    }
  }

  return { accepted, rejected, serverSeq: await maxSeq(turso.db, userId) };
}

/** pull: since より後の変更ログを時系列順に返す。 */
export async function pullChanges(
  turso: TursoDb,
  userId: string,
  since: number,
): Promise<PullResponse> {
  const rows = await turso.db
    .select({
      seq: changes.seq,
      entity: changes.entity,
      entity_id: changes.entity_id,
      payload: changes.payload,
    })
    .from(changes)
    .where(and(eq(changes.user_id, userId), gt(changes.seq, since)))
    .orderBy(asc(changes.seq))
    .limit(1000);

  const list: SyncChange[] = rows.map((r) => ({
    seq: r.seq,
    entity: r.entity as Entity,
    id: r.entity_id,
    payload: JSON.parse(r.payload) as SyncEntityRow,
  }));
  const nextSeq = list.length > 0 ? list[list.length - 1]!.seq : since;
  return { changes: list, nextSeq };
}

/** ゴミ箱 retention の既定値（日）。サーバー側の scheduled バッチとクライアント既定値で一致させる。 */
export const DEFAULT_TRASH_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;

/** settings (user_id, id='local') の `data.trash.retentionDays` を読む。不正値 / 無ければ既定 30。 */
async function retentionForUser(db: Db, userId: string): Promise<number> {
  const rows = await db
    .select({ data: settings.data })
    .from(settings)
    .where(and(eq(settings.user_id, userId), eq(settings.id, 'local')))
    .limit(1);
  const data = rows[0]?.data;
  if (!data) return DEFAULT_TRASH_RETENTION_DAYS;
  try {
    const days = Number(
      (JSON.parse(data) as { trash?: { retentionDays?: unknown } })?.trash
        ?.retentionDays,
    );
    if (Number.isFinite(days) && days > 0) return Math.round(days);
  } catch {
    // 壊れた settings JSON は既定値にフォールバックする。
  }
  return DEFAULT_TRASH_RETENTION_DAYS;
}

/**
 * retention を過ぎた purged 行を物理削除しストレージを解放する（scheduled cron 用）。
 *
 * - purge の受領時に upsert されている `purged` ledger は物理削除後も残す
 *   （古い端末の再 push 拒否に使い続けるため）。
 * - 削除対象は「ユーザーごとの retention 設定期間を過ぎた purged notes」と、
 *   それに紐づく / 孤児化した note_tags 行（クライアント側の孤児 sweep と同条件）。
 * - 返り値は削除した行数の合計（logging 用）。
 *
 * 引数 `now` はテストで時刻を固定するためのもの。
 */
export async function sweepPurgedRows(
  turso: TursoDb,
  now = Date.now(),
): Promise<number> {
  const users = await turso.db
    .selectDistinct({ user_id: notes.user_id })
    .from(notes)
    .where(sql`${notes.purged_at} IS NOT NULL`);

  let total = 0;
  for (const { user_id } of users) {
    const retentionDays = await retentionForUser(turso.db, user_id);
    const cutoff = now - retentionDays * DAY_MS;

    const deletedNotes = await turso.db
      .delete(notes)
      .where(
        and(
          eq(notes.user_id, user_id),
          sql`${notes.purged_at} IS NOT NULL`,
          lte(notes.purged_at, cutoff),
        ),
      );
    total += deletedNotes.rowsAffected;

    // purged / 物理削除済みの note に紐づく note_tags もまとめて消す。
    // 条件はクライアントの孤児 sweep と同じ「清い note（purged_at IS NULL）に属さない行」。
    const deletedLinks = await turso.db.delete(note_tags).where(
      and(
        eq(note_tags.user_id, user_id),
        sql`${note_tags.purged_at} IS NOT NULL
              OR ${note_tags.note_id} NOT IN
                (SELECT id FROM notes WHERE user_id = ${user_id} AND purged_at IS NULL)`,
      ),
    );
    total += deletedLinks.rowsAffected;
  }
  return total;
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
