import type { Client } from '@libsql/client/web';

/**
 * Better Auth のコアテーブル（v1.x 既定スキーマ）。
 * テーブル名・カラム名は camelCase で better-auth 既定と一致させる。
 * 日時は Epoch ミリ秒の INTEGER。
 */
const AUTH_DDL = [
  `CREATE TABLE IF NOT EXISTS "user" (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    emailVerified INTEGER NOT NULL DEFAULT 0,
    image TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS session (
    id TEXT PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    ipAddress TEXT,
    userAgent TEXT,
    expiresAt INTEGER NOT NULL,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS account (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    accountId TEXT NOT NULL,
    providerId TEXT NOT NULL,
    accessToken TEXT,
    refreshToken TEXT,
    idToken TEXT,
    accessTokenExpiresAt INTEGER,
    refreshTokenExpiresAt INTEGER,
    scope TEXT,
    password TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS verification (
    id TEXT PRIMARY KEY,
    identifier TEXT NOT NULL,
    value TEXT NOT NULL,
    expiresAt INTEGER NOT NULL,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  )`,
];

/**
 * 同期用テーブル（アプリデータ）。ユーザーごとに user_id でスコープする。
 * 変更ログ(changes)は pull の差分供給源（seq は AUTOINCREMENT で単調増加）。
 */
const SYNC_DDL = [
  `CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    folder_id TEXT,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER,
    purged_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notes_user_updated ON notes(user_id, updated_at)`,
  `CREATE INDEX IF NOT EXISTS idx_notes_user_folder ON notes(user_id, folder_id)`,
  `CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    parent_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_folders_user_updated ON folders(user_id, updated_at)`,
  `CREATE TABLE IF NOT EXISTS settings (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER,
    PRIMARY KEY (user_id, id)
  )`,
  `CREATE TABLE IF NOT EXISTS changes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_changes_user_seq ON changes(user_id, seq)`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tags_user_updated ON tags(user_id, updated_at)`,
  // note_tags の id は client 生成の複合 id (`${noteId}:${tagId}`)。
  `CREATE TABLE IF NOT EXISTS note_tags (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    note_id TEXT NOT NULL,
    tag_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER,
    purged_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_note_tags_user_updated ON note_tags(user_id, updated_at)`,
  `CREATE INDEX IF NOT EXISTS idx_note_tags_user_note ON note_tags(user_id, note_id)`,
  // 完全削除の復活防止 ledger。物理削除後も行を残し、purged 済み id への再 push を拒否する。
  `CREATE TABLE IF NOT EXISTS purged (
    user_id TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    purged_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, entity, entity_id)
  )`,
];

export const DDL: string[] = [...AUTH_DDL, ...SYNC_DDL];

/**
 * 既存 DB（Turso にデータがある）向けの冪等なカラム追加。
 *
 * `CREATE TABLE IF NOT EXISTS` は既存テーブルへカラムを足さないため、
 * デプロイ済みの DB には `ALTER TABLE ... ADD COLUMN` で `purged_at` を足す。
 * 列の存在を `PRAGMA table_info` で確認してから実行するので何度呼んでも安全。
 * 新規 DB は上の DDL の CREATE TABLE に列が含まれているため、ここは何もしない。
 */
async function ensureColumn(
  client: Client,
  table: 'notes' | 'note_tags',
  column: 'purged_at',
): Promise<void> {
  const info = await client.execute(`PRAGMA table_info(${table})`);
  const exists = info.rows.some((r) => String(r.name) === column);
  if (!exists) {
    await client.execute(`ALTER TABLE ${table} ADD COLUMN ${column} INTEGER`);
  }
}

/** 冪等スキーマ初期化。Worker の初回リクエスト時に実行される。 */
export async function ensureSchema(client: Client): Promise<void> {
  for (const statement of DDL) {
    await client.execute(statement);
  }
  await ensureColumn(client, 'notes', 'purged_at');
  await ensureColumn(client, 'note_tags', 'purged_at');
}

// ---- 行の型（同期テーブル。better-auth 側のテーブル定義は db/schema.ts が持つ） ----
export interface AuthUserRow {
  id: string;
  name: string;
  email: string | null;
  emailVerified: number;
  image: string | null;
  createdAt: number;
  updatedAt: number;
}
export interface AuthSessionRow {
  id: string;
  token: string;
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: number;
  createdAt: number;
  updatedAt: number;
}
export interface AuthAccountRow {
  id: string;
  userId: string;
  accountId: string;
  providerId: string;
  accessToken: string | null;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: number | null;
  refreshTokenExpiresAt: number | null;
  scope: string | null;
  password: string | null;
  createdAt: number;
  updatedAt: number;
}
export interface AuthVerificationRow {
  id: string;
  identifier: string;
  value: string;
  expiresAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChangeRow {
  seq: number;
  user_id: string;
  entity: string;
  entity_id: string;
  payload: string;
  created_at: number;
}

/** Sync wire types — single source of truth in `@note-app/sync-contract`. */
export type {
  SyncNoteRow as NoteRow,
  SyncFolderRow as FolderRow,
  SyncSettingsRow as SettingsRow,
  SyncTagRow as TagRow,
  SyncNoteTagRow as NoteTagRow,
  SyncEntity as SyncEntityKind,
  SyncEntity,
  SyncEntityRow,
  SyncChange,
  SyncSendRow,
  PushResponse,
  PullResponse,
} from '@note-app/sync-contract';

export { SYNC_ENTITIES, isSyncEntity } from '@note-app/sync-contract';
