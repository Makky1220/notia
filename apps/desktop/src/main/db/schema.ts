import type { DatabaseSync } from 'node:sqlite';

/** Current schema version stored in `PRAGMA user_version`. */
export const SCHEMA_VERSION = 6;

const MIGRATIONS: string[] = [
  // v1: notes / folders / settings / sync_meta + FTS5 (trigram) on notes.
  `
  CREATE TABLE folders (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    parent_id  TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX idx_folders_parent ON folders(parent_id);
  CREATE INDEX idx_folders_deleted ON folders(deleted_at);

  CREATE TABLE notes (
    id         TEXT PRIMARY KEY,
    folder_id  TEXT,
    title      TEXT NOT NULL,
    content    TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX idx_notes_folder ON notes(folder_id);
  CREATE INDEX idx_notes_deleted ON notes(deleted_at);

  CREATE TABLE settings (
    user_id    TEXT PRIMARY KEY,
    data       TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE sync_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE VIRTUAL TABLE note_fts USING fts5(
    title,
    content,
    tokenize = 'trigram',
    content = 'notes',
    content_rowid = 'rowid'
  );

  CREATE TRIGGER notes_ai AFTER INSERT ON notes BEGIN
    INSERT INTO note_fts(rowid, title, content)
    VALUES (new.rowid, new.title, new.content);
  END;
  CREATE TRIGGER notes_ad AFTER DELETE ON notes BEGIN
    INSERT INTO note_fts(note_fts, rowid, title, content)
    VALUES ('delete', old.rowid, old.title, old.content);
  END;
  CREATE TRIGGER notes_au AFTER UPDATE ON notes BEGIN
    INSERT INTO note_fts(note_fts, rowid, title, content)
    VALUES ('delete', old.rowid, old.title, old.content);
    INSERT INTO note_fts(rowid, title, content)
    VALUES (new.rowid, new.title, new.content);
  END;
  `,
  // v2: outbox — 同期対象を洗い出す dirty フラグ。
  // すべてのアプリ書き込み (notes/folders/settings) で登録され、
  // push 成功（またはサーバー勝ちの引き戻し適用）で消える。
  `
  CREATE TABLE outbox (
    entity     TEXT NOT NULL,
    entity_id  TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (entity, entity_id)
  );
  CREATE INDEX idx_outbox_created ON outbox(created_at);
  `,
  // v3: tags / note_tags — フォルダとは独立した平坦な分類軸。
  // 既存テーブルと同様に FOREIGN KEY を宣言せず、整合性は repository 層で担保する。
  // note_tags の id は `${noteId}:${tagId}` の client 生成複合 id。
  `
  CREATE TABLE tags (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX idx_tags_deleted ON tags(deleted_at);

  CREATE TABLE note_tags (
    id         TEXT PRIMARY KEY,
    note_id    TEXT NOT NULL,
    tag_id     TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );
  CREATE INDEX idx_note_tags_note ON note_tags(note_id);
  CREATE INDEX idx_note_tags_tag ON note_tags(tag_id);
  CREATE INDEX idx_note_tags_deleted ON note_tags(deleted_at);
  `,
  // v4: purged_at — ゴミ箱からの完全削除（purge）マーカー。
  // deleted_at（トombstone）が「同期で消えた扱い」なのに対し、purged_at は
  // 「どの端末・サーバーからも復元不能に消えた」ことを意味する。
  // 既存行には NULL が入るため、新規・既存どちらの DB でも安全に追加できる。
  `
  ALTER TABLE notes ADD COLUMN purged_at INTEGER;
  ALTER TABLE note_tags ADD COLUMN purged_at INTEGER;
  `,
  // v5: rel_path — ノートを支える vault 内ファイルの相対パス。
  // notes / folders は vault の派生インデックスであり、ソース・オブ・トゥルースは
  // vault 内の .md ファイル。rel_path は vault ルートからの POSIX 相対パスを保持する。
  // UNIQUE 制約を付けるが SQLite は複数の NULL を許容するため、初回スキャンで
  // バックフィルされるまでの既存行（v5 以前）は NULL のまま共存できる。
  `
  ALTER TABLE notes ADD COLUMN rel_path TEXT;
  CREATE UNIQUE INDEX idx_notes_rel_path ON notes(rel_path);
  `,
  // v6: Turso 同期の廃止に伴い、同期専用だったテーブルを削除する。
  // 履歴の v1/v2 定義は既存 DB の移行連鎖のためにそのまま残す。
  `
  DROP TABLE IF EXISTS outbox;
  DROP TABLE IF EXISTS sync_meta;
  `,
];

/** Apply pending migrations. Idempotent per `PRAGMA user_version`. */
export function migrate(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as {
    user_version: number;
  };
  let version = row?.user_version ?? 0;

  for (let i = version; i < SCHEMA_VERSION; i++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    version = i + 1;
  }
}
