# ローカルデータモデルと同期コントラクト

この doc はローカル `notes.db`（`app.getPath('userData')/notes.db`、SQLite / WAL モード）のスキーマと、その行をサーバー（Turso ミラー）へ持ち出す同期プロトコルの参照です。記載時点でローカルスキーマは `apps/desktop/src/main/db/schema.ts` の `SCHEMA_VERSION = 4`（= `PRAGMA user_version = 4`）です。正はそれぞれ `apps/desktop/src/main/db/schema.ts` / `repositories.ts`、`@note-app/sync-contract`、`apps/desktop/src/main/sync/sync-store.ts` / `sync-engine.ts`、`apps/backend/src/schema.ts` / `apps/backend/src/sync.ts`。

時刻はすべて Epoch ミリ秒の INTEGER です。削除は物理削除ではなく `deleted_at` にタイムスタンプを立てるソフトデリート（tombstone）で表します。**ゴミ箱からさらに「完全削除」（purge）した行は `purged_at`** を立て、`deleted_at` は「同期で消えた扱い」なのに対し `purged_at` は「どの端末・サーバーからも復元不能に消えた」ことを意味します。どのテーブルも `FOREIGN KEY` を宣言せず、参照の整合性は repository 層で担保します。

## テーブル

| テーブル    | 役割                                                                                   | 主な列                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `folders`   | フォルダ（`parent_id` で入れ子可）                                                     | `id` PK, `name`, `parent_id`, `created_at`, `updated_at`, `deleted_at`                                                            |
| `notes`     | ノート本文。1 ノート : 0..1 フォルダ                                                   | `id` PK, `folder_id`, `title`, `content`, `created_at`, `updated_at`, `deleted_at`, `purged_at`                                   |
| `settings`  | 設定 JSON。クライアントは `user_id = 'local'` の 1 行だけを使う                        | `user_id` PK, `data`, `updated_at`                                                                                                |
| `sync_meta` | ローカルの同期カーソル（`server_seq` など）                                            | `key` PK, `value`                                                                                                                 |
| `outbox`    | 未 push の変更（dirty フラグ）                                                         | `entity`, `entity_id`, `created_at`, PK (`entity`, `entity_id`)                                                                   |
| `note_fts`  | FTS5 全文検索用仮想表。`tokenize = 'trigram'`、`content = 'notes'` の external content | `title`, `content`（`rowid` が `notes.rowid` と対応）                                                                             |
| `tags`      | タグ。フォルダとは独立したフラットな分類軸                                             | `id` PK, `name`, `created_at`, `updated_at`, `deleted_at`                                                                         |
| `note_tags` | ノート⇄タグの関連                                                                      | `id` PK（`${noteId}:${tagId}` の client 生成複合 id）, `note_id`, `tag_id`, `created_at`, `updated_at`, `deleted_at`, `purged_at` |

補足:

- `note_fts` は `notes_ai` / `notes_ad` / `notes_au` トリガで `notes` と常に同期されます（external content FTS5 なので、インデックス行は `notes` の該当行を写した擬似テーブル）。行の直接編集は `notes` 側だけで行います。
- `tags.name` は保存時に trim + 内部空白の連続を 1 空白に正規化します。重複判定・並び順は大文字小文字を区別しない（`COLLATE NOCASE`）一方で、表示は保存された表記のままです。
- `note_tags` の関連解除は `deleted_at` の設定で行います。ノート削除（`deleteNote`）では関連行を消さないため、ノートが復活すれば関連が再表示されます。

## インデックス

| インデックス            | 対象                    | 用途                                                                   |
| ----------------------- | ----------------------- | ---------------------------------------------------------------------- |
| `idx_folders_parent`    | `folders(parent_id)`    | ツリー構築時の子フォルダ引き                                           |
| `idx_folders_deleted`   | `folders(deleted_at)`   | 生存行の抽出（`deleted_at IS NULL`）                                   |
| `idx_notes_folder`      | `notes(folder_id)`      | フォルダ単位のノート一覧                                               |
| `idx_notes_deleted`     | `notes(deleted_at)`     | 生存行の抽出                                                           |
| `idx_outbox_created`    | `outbox(created_at)`    | push 対象を古い順に並べる                                              |
| `idx_tags_deleted`      | `tags(deleted_at)`      | 生存タグ一覧の抽出                                                     |
| `idx_note_tags_note`    | `note_tags(note_id)`    | ノート単位のタグ取得（`getNoteTags` / `setNoteTags`）                  |
| `idx_note_tags_tag`     | `note_tags(tag_id)`     | タグ単位のノート絞り込み（`listNotesByTag`）とタグ削除時の解除対象収集 |
| `idx_note_tags_deleted` | `note_tags(deleted_at)` | 有効な関連行の抽出                                                     |

## マイグレーション方針

- `MIGRATIONS` は順序付きの SQL 配列で、要素 index + 1 がそのまま `PRAGMA user_version` になります（v1: `folders` / `notes` / `settings` / `sync_meta` + FTS5、v2: `outbox`、v3: `tags` / `note_tags`、v4: `notes` / `note_tags` に `purged_at` を `ALTER TABLE ADD COLUMN`）。
- `migrate(db)` は現在の `user_version` 以降のマイグレーションだけを順に適用するため、再実行しても既存 DB は壊れません（冪等）。
- 各マイグレーションは `BEGIN` / `COMMIT` を明示し、失敗時は `ROLLBACK` してから例外を投げます。成功後にだけ `PRAGMA user_version` を更新します。
- down マイグレーションは用意しません。スキーマの巻き戻しはアプリの revert と人手での列削除で行います。
- サーバー（Turso / Cloudflare Workers）側は `ensureSchema` の `CREATE TABLE IF NOT EXISTS` だけで、drizzle-kit の生成マイグレーションは使いません。ただしクエリは Kysely ではなく **drizzle-orm** を使います（スキーマ定義は `apps/backend/src/db/schema.ts`）。DDL と drizzle 定義は二重管理になるため、`apps/backend/src/db/schema.drift.test.ts` が両者を `PRAGMA` でつき合わせて乖離を検出します。どちらか一方を変えたら必ずこのテストが red になることを確認してください。

## 同期エンティティモデル

同期対象の行は snake_case（`@note-app/sync-contract`）で、トランスポート形状はサーバー側（`apps/backend/src/schema.ts`）と一致します。

| エンティティ | ローカルテーブル | 同期 id                                                   |
| ------------ | ---------------- | --------------------------------------------------------- |
| `note`       | `notes`          | `notes.id`                                                |
| `folder`     | `folders`        | `folders.id`                                              |
| `settings`   | `settings`       | `'local'`（サーバーでは `user_id` ごとに 1 行）           |
| `tag`        | `tags`           | `tags.id`                                                 |
| `note_tag`   | `note_tags`      | `${noteId}:${tagId}`（端末に依らず決まる client 生成 id） |

規則:

- **LWW**: 同期行は `id` / `created_at` / `updated_at` / `deleted_at` を持ち、`updated_at` が大きい側が勝ちます。pull 側は `shouldApplyRemoteRow`（ローカル行が無い、または `remote.updated_at >= local.updated_at` のときだけ適用）、push 側は `lwwOursWins` で同じ比較を行います。同値は push 側が勝ち、両側が対称なので収束します。
- **tombstone の保持**: `applyRemoteRow` は `deleted_at` のある行も upsert して残し、参照側は `deleted_at IS NULL` で隠します。削除を他端末へ伝播させるため tombstone を消すのはありません。
- **purge（完全削除）**: `purged_at` のある note は**参照側からも push 側からも存在しない扱い**です。push 側は `rowSnapshot` が purged 行を返します（サーバーへ運ぶため）。リモートの purged 行（`applyRemoteRow`）はローカルから**物理削除**します（紐づく `note_tags` も）。purge した側のローカル行も、次の pull で自分の purge 変更が帰ってきて `applyRemoteRow` が物理削除します。オフライン中に purge した行は削除されずローカルに残りますが、全クエリ・FTS 検索から不可視（`deleted_at IS NOT NULL` のまま）なため表示への影響は無く、次回オンライン時の pull で解消されます（容量のみ消費）。`purged_at IS NULL`（＝purged でない）note に属さない `note_tags` は `sweepOrphanNoteTags` が掃除します（復元されてはいけない孤児行対策）。
- **outbox**: すべての mutator は `enqueueChange(db, entity, id)` で `(entity, entity_id, created_at)` を `ON CONFLICT(entity, entity_id) DO NOTHING` で登録します（冪等）。push 時に `rowSnapshot` でその時点的行を採取し、accepted およびサーバー勝ちの rejected 適用後に `clearOutbox` で消します。同期エンジンからのリモート適用は outbox を登録しません（ループ防止）。
- **未知エンティティ**: `rowSnapshot` / `localUpdatedAt` / `applyRemoteRow` は `SyncEntity` に無い値を受けると `never` 引数の到達点（`unknownEntity`）で必ず throw します。未登録エンティティが `settings` へ黙って落ちることはありません。
- **UI 通知**: pull で `tag` / `note_tag` が適用されると `sync:tags-changed`（payload は `{ noteIds }`。`note_tag` の `note_id` を集めたもの）を broadcast し、タグ一覧・エディタのチップ・選択中のフィルタ結果を更新します。`note` は `sync:notes-changed`、`settings` は `sync:settings-changed` です。

## サーバー側のマルチユーザー分離

- 同期テーブルは `notes` / `folders` / `settings` / `tags` / `note_tags` と変更ログ `changes`（`seq` は `AUTOINCREMENT` で単調増加）。アプリデータを扱う全テーブルが `user_id` を持ち、読み書きのクエリはすべて `user_id = ?` でスコープします（`selectRow` / `upsertRow` / `maxSeq` / `pullChanges`）。`settings` だけは PK が `(user_id, id)` で構造的に分離されています。
- **`purged` ledger**: サーバーは purged 行の受領時に `purged(user_id, entity, entity_id, purged_at)` を upsert します（`entity` / `entity_id` は note / note_tag）。物理削除後も ledger は残し、ledger に載った id への「purged でない」再 push（古い端末の復活試行）は silent skip します。サーバーの LWW は purged 優先（既存が purged なら上書きされない／受信が purged ならタイムスタンプに関わらず受領）です。既存・受信が**ともに purged** のときは `purged_at` の単調性を守り、受信が同じか以後の時刻を持つ場合のみ受領します（背後の日時を持った再 push で purge 時刻が後退しないようにする）。
- **retention と物理削除**: サーバーの `scheduled` cron（既定毎日 03:00 UTC）が `sweepPurgedRows` を実行し、retention を過ぎた purged 行を物理削除します。retention は既定 30 日で、`settings`（`user_id=… の 1 行）の `data.trash.retentionDays`があればユーザーごとに上書きします。クライアント側も`sweepExpiredTrash` を起動時に実行します。
- push 時に、他ユーザーが同じ `id` を所有する行は内容を返さずに skip します（cross-user guard。`settings` だけは PK が `(user_id, id)` なので構造的に分離済みで対象外です）。
- 未知エンティティは `UnknownEntityError`（`apps/backend/src/sync.ts`）を throw し、`POST /api/sync/push` は `{ error: 'unknown entity', entity }` の **HTTP 400** を返します。クライアントは outbox を保持したまま失敗するため、黙って捨てられる（データ損失）ことがありません。主目的は、Worker 未デプロイのままクライアントを先行リリースした際の「無言の drop」の防止です。

## 既知の制約 / スコープ外

- **purged 行のサーバー残留**: マーカー方式のため、purged 行は retention（既定 30 日。`trash.retentionDays` で上書き可能）が経過するまでサーバーテーブルに残ります。UI・同期対象には見えず、物理削除はバッチ（サーバー cron / クライアント起動時 sweep）による遅延解放です。
- **フォルダ単位のゴミ箱・復元**: フォルダ削除は既存の再帰 tombstone 化のままです。フォルダに含まれていたノートのみゴミ箱に現れます。
- **ゴミ箱内での編集・プレビュー**: 復元 / 完全削除のみの操作 UI です（バージョン履歴・差分 UI も既存スコープ外のまま）。
- サーバー pull は `LIMIT 1000` の窓を持ちますが、クライアントは窓が満杯の間 `since` を進めて再取得するループ（最大 100 ページ）で全量を適用し、`nextSeq <= since` なら異常として打ち切ります。
