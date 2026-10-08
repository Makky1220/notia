import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

/**
 * Drizzle テーブル定義。
 *
 * 実 DB のスキーマは `backend/src/schema.ts` の `DDL`（冪等 CREATE TABLE）が正であり、
 * このファイルはその**型付きビュー**にすぎない。Turso には既存データがあるため、ここでは
 * テーブル名・カラム名・NULL 許容・既定値を DDL と 1 文字も変えず対応付ける
 * （データ移行・スキーマ変更を発生させないため）。
 * `backend/src/db/schema.drift.test.ts` が DDL とこの定義の乖離を検出する。
 *
 * 命名規則が 2 系統あるのは意図的で、移行の前後でスキーマを変えないため：
 * - auth 系: better-auth 既定スキーマに合わせて **プロパティ名・カラム名とも camelCase**。
 *   better-auth の Drizzle アダプタは `table[フィールド名]` で引くので、**プロパティ名の一致** が実際に効く。
 *   そのために列名も既存の Turso スキーマに合わせておくことでデータ移行が要らない。
 * - 同期系: クライアントとの wire 形式（`changes.payload` の JSON）が snake_case のまま
 *   なので、**プロパティ名もカラム名も snake_case** にして、`SyncEntityRow` と構造的に一致させる
 */

/** Better Auth のコアテーブル（v1.x 既定スキーマ）。 */
export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email'),
  emailVerified: integer('emailVerified').notNull().default(0),
  image: text('image'),
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  expiresAt: integer('expiresAt').notNull(),
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: integer('accessTokenExpiresAt'),
  refreshTokenExpiresAt: integer('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
});

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expiresAt').notNull(),
  createdAt: integer('createdAt').notNull(),
  updatedAt: integer('updatedAt').notNull(),
});

/**
 * 同期用テーブル（アプリデータ）。ユーザーごとに user_id でスコープする。
 * 変更ログ(changes)は pull の差分供給源（seq は AUTOINCREMENT で単調増加）。
 *
 * notes / folders / tags / note_tags は FOREIGN KEY を宣言しない。既存 DDL の方針を
 * そのまま引き継いでおり、整合性はクエリ層（user_id 条件の付与）で担保する。
 */
export const notes = sqliteTable(
  'notes',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull(),
    folder_id: text('folder_id'),
    title: text('title').notNull().default(''),
    content: text('content').notNull().default(''),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted_at: integer('deleted_at'),
    purged_at: integer('purged_at'),
  },
  (table) => [
    index('idx_notes_user_updated').on(table.user_id, table.updated_at),
    index('idx_notes_user_folder').on(table.user_id, table.folder_id),
  ],
);

export const folders = sqliteTable(
  'folders',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull(),
    name: text('name').notNull(),
    parent_id: text('parent_id'),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted_at: integer('deleted_at'),
  },
  (table) => [
    index('idx_folders_user_updated').on(table.user_id, table.updated_at),
  ],
);

/** settings は (user_id, id) の複合 PK。id だけだと他ユーザーと衝突するため。 */
export const settings = sqliteTable(
  'settings',
  {
    user_id: text('user_id').notNull(),
    id: text('id').notNull(),
    data: text('data').notNull().default('{}'),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted_at: integer('deleted_at'),
  },
  (table) => [primaryKey({ columns: [table.user_id, table.id] })],
);

export const changes = sqliteTable(
  'changes',
  {
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    user_id: text('user_id').notNull(),
    entity: text('entity').notNull(),
    entity_id: text('entity_id').notNull(),
    payload: text('payload').notNull(),
    created_at: integer('created_at')
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [index('idx_changes_user_seq').on(table.user_id, table.seq)],
);

export const tags = sqliteTable(
  'tags',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull(),
    name: text('name').notNull(),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted_at: integer('deleted_at'),
  },
  (table) => [
    index('idx_tags_user_updated').on(table.user_id, table.updated_at),
  ],
);

/** note_tags の id は client 生成の複合 id (`${noteId}:${tagId}`)。 */
export const note_tags = sqliteTable(
  'note_tags',
  {
    id: text('id').primaryKey(),
    user_id: text('user_id').notNull(),
    note_id: text('note_id').notNull(),
    tag_id: text('tag_id').notNull(),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted_at: integer('deleted_at'),
    purged_at: integer('purged_at'),
  },
  (table) => [
    index('idx_note_tags_user_updated').on(table.user_id, table.updated_at),
    index('idx_note_tags_user_note').on(table.user_id, table.note_id),
  ],
);

/**
 * 完全削除の復活防止 ledger。purge の受領時に upsert し、物理削除後も行を残す。
 * プライマリキーは (user_id, entity, entity_id)。少なくとも note / note_tag を記録する。
 */
export const purged = sqliteTable(
  'purged',
  {
    user_id: text('user_id').notNull(),
    entity: text('entity').notNull(),
    entity_id: text('entity_id').notNull(),
    purged_at: integer('purged_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.user_id, table.entity, table.entity_id] }),
  ],
);

/** `drizzle(client, { schema })` に渡すテーブル集合。better-auth の schema 名と一致させる。 */
export const schema = {
  user,
  session,
  account,
  verification,
  notes,
  folders,
  settings,
  changes,
  tags,
  note_tags,
  purged,
};
