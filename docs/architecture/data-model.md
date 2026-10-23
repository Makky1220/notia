# ローカルデータモデル（vault ・ SQLite 派生インデックス）

この doc は note-app-desktop の**ローカルデータモデル**の参照です。v1 で持っていたクラウド同期（サーバー・同期プロトコル）は M4 で完全に削除されました。クラウド同期・認証はこのアプリに**存在しません**。

データは 2 つの層で成り立ちます。

1. **ソース・オブ・トゥルース = vault 内の `.md` ファイル**（ユーザーが選んだフォルダ）
2. **派生インデックス = ローカル SQLite**（`app.getPath('userData')/notes.db`、WAL モード）

正はそれぞれ `apps/electron-vite/src/main/vault/`（frontmatter / vault-store / vault-index / vault-repository）と `apps/electron-vite/src/main/db/`（schema / repositories）です。記載時点で SQLite スキーマは `SCHEMA_VERSION = 6`（= `PRAGMA user_version = 6`）。SQLite 側は検索・一覧・設定キャッシュに使い、**DB を消しても vault から再構築できます**。

時刻はすべて Epoch ミリ秒の INTEGER です。

## vault ファイルの形式

各ノートは vault 内の 1 `.md` ファイルで、`---` 区切りの最小 YAML サブセット frontmatter が先頭に付きます（`vault/frontmatter.ts` が parse / serialize）。**`title` は故意に書かれません** — ノートのタイトルはファイル名です。

```text
---
id: 6f1c2f10-1111-4222-8333-444455556666
tags: [work, 企画]
created: 1728000000000
updated: 1728000000100
deleted: 1728000000200
---
body text
```

- `id` — ノートの UUID。ファイルやフォルダが動いても変わらない不変の id
- `tags` — フラットなタグ名の配列。inline list / 単一スカラー / block list のいずれも読める
- `created` / `updated` — Epoch ミリ秒
- `deleted` — ゴミ箱行き（ソフト削除）の時刻。無い / `null` なら生存。ファイルは残る
- 未知キー（`aliases:` など）は parse → serialize で元の順序のまま保持される（外部エディタとの相互運用）
- CRLF・UTF-8 BOM の読み取りは許容、書出しは常に LF。本文はバイト単位で保持
- 不正な frontmatter は `{ ok: false }` を返し、本文を改変しない

## 画像アセット（`assets/`）

画像は vault 直下の `assets/` に置きます。ノート本文の Markdown からは**vault ルート相対の POSIX パス**（`![name](assets/name.png)`）で参照するため、ノートを移動・改名してもリンクは壊れません。

- `assets/` は**最初の画像挿入時にだけ遅延作成**されます。画像が 1 枚も無い vault に空ディレクトリは作りません（`.gitkeep` は作りません）。この点は空フォルダを `.gitkeep` で保持する通常フォルダの規則と明確に異なります
- `assets/` は note index / folder index の対象外です（`.md` でも `.gitkeep` でもないため、サイドバーのフォルダ一覧には現れません）
- vault の auto-commit は `git add -A` 相当なので、`assets/` に保存された画像も `chore: autosave ...` のコミットに含まれます
- 保存は main の `image:attach` IPC（`attachImage`）が行います。外部ファイルは `assets/` へコピーし、一意名（重複は `name (2).png`）・拡張子検証・25 MiB 上限を適用します。vault 内の既存画像は**複製せず**、その vault 相対パスをリンクします
- 配信は独自プロトコル `note-asset://vault/<path>` です。main の protocol handler が `readAsset` を呼び、`resolveWithinVault` による traversal / 絶対パス拒否、画像拡張子の whitelist、`realpath` による symlink の vault 境界確認を行います。失敗は 404 で、レンダラーへ例外を投げません
- ソース・オブ・トゥルースは `apps/electron-vite/src/shared/image.ts`（対応形式・MIME・上限の定数）と `apps/electron-vite/src/main/vault/assets.ts`（保存・読み出し・境界検証）です

## フォルダ・タグの id 規則

SQLite の FK はどのテーブルにも宣言しません（整合性は repository / vault-repository 層で担保）。

| エンティティ | vault での表現                                       | `id` 規則                                                 |
| ------------ | ---------------------------------------------------- | --------------------------------------------------------- |
| note         | `<相対パス>/<filename>.md`                           | frontmatter の UUID（ファイル名変更で不変）               |
| folder       | ディレクトリ                                         | **vault ルートからの POSIX 相対パス**（ルートは `null`）  |
| tag          | frontmatter `tags` の名前（大文字小文字は無視）      | `tag:<名前の小文字化>`（初見の表記を `tags.name` に保持） |
| note_tag     | ノートの frontmatter に載る（DB はインデックスのみ） | `${noteId}:${tagId}`                                      |
| settings     | 非対応（SQLite のみ）                                | `user_id = 'local'` の 1 行                               |

- 空フォルダは `.gitkeep` で永続化します。`rebuildVaultIndex` は「生存ノートを持つ、または `.gitkeep` を持つ」ディレクトリ（とその祖先すべて）をフォルダとして扱います。フォルダ削除は「配下ノートを frontmatter `deleted` で一括ゴミ箱行き + `.gitkeep` 削除 + `folders` 行の除去」で表し、再スキャンで復活しません
- タグの重複判定は `COLLATE NOCASE` で行い、表示は保存された表記のままです。タグ名は trim + 内部空白の 1 空白への正規化を経ます

## SQLite スキーマ（v6）

| テーブル    | 役割                                                                          | 主な列                                                                                         |
| ----------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `folders`   | vault ディレクトリの派生インデックス（`parent_id` は POSIX 相対パスの祖先性） | `id` PK（=`rel パス`）, `name`, `parent_id`, `created_at`, `updated_at`, `deleted_at`          |
| `notes`     | vault `.md` の派生インデックス（本文・FTS もここ）                            | `id` PK, `folder_id`, `title`, `content`, `created_at`, `updated_at`, `deleted_at`, `rel_path` |
| `settings`  | 設定 JSON（`local` 行 1 つ。`vault.path` と `graph` セクションを含む）        | `user_id` PK, `data`, `updated_at`                                                             |
| `note_fts`  | FTS5 全文検索用仮想表（`tokenize = 'trigram'`、external content = `notes`）   | `title`, `content`（`rowid` が `notes.rowid` と対応）                                          |
| `tags`      | タグの派生インデックス                                                        | `id` PK（=`tag:<小文字名>`）, `name`, `created_at`, `updated_at`, `deleted_at`                 |
| `note_tags` | ノート⇄タグ関連の派生インデックス                                             | `id` PK（`${noteId}:${tagId}`）, `note_id`, `tag_id`, `created_at`, `updated_at`, `deleted_at` |

補足:

- 同期専用だったテーブル（v1 の同期カーソル／v2 の変更追跡）は v6 で DROP 済み。`purged_at` 列は v4 で追加されたが、現在の vault モデルでは purge は**ファイルの物理削除**で行うため使用しません（`notes.purged_at` は既存 DB には残るが書きません）
- `note_fts` は `notes_ai` / `notes_ad` / `notes_au` トリガで `notes` と常に同期されます。行の直接編集は `notes` 側だけです
- `notes.rel_path`（v5 追加、UNIQUE 索引 `idx_notes_rel_path`）は vault ルートからの POSIX 相対パス。実際は `vault-repository.ts` が `notes` 行とファイルを対応づけるのに使い、インデックス再構築でバックフィルされます

## インデックス

| インデックス            | 対象                    | 用途                                         |
| ----------------------- | ----------------------- | -------------------------------------------- |
| `idx_folders_parent`    | `folders(parent_id)`    | ツリー構築時の子フォルダ引き                 |
| `idx_folders_deleted`   | `folders(deleted_at)`   | 生存行の抽出（`deleted_at IS NULL`）         |
| `idx_notes_folder`      | `notes(folder_id)`      | フォルダ単位のノート一覧                     |
| `idx_notes_deleted`     | `notes(deleted_at)`     | 生存行の抽出                                 |
| `idx_notes_rel_path`    | `notes(rel_path)`       | vault ファイル→行の対応（UNIQUE）            |
| `idx_tags_deleted`      | `tags(deleted_at)`      | 生存タグ一覧の抽出                           |
| `idx_note_tags_note`    | `note_tags(note_id)`    | ノート単位のタグ取得（`getNoteTags`）        |
| `idx_note_tags_tag`     | `note_tags(tag_id)`     | タグ単位のノート絞り込み（`listNotesByTag`） |
| `idx_note_tags_deleted` | `note_tags(deleted_at)` | 有効な関連行の抽出                           |

## 読み書きの経路

- **書き込みはすべて vault を通る**: `vault-repository.ts` が前後で `.md`（frontmatter + 本文）を書き、続けて SQLite インデックス行を更新します。`db/repositories.ts` は 2026 年 10 月の整理で**読み取り専用**になりました（一覧・ツリー・検索・設定・タグ参照のみ。`vault.path` も `storeSettings` 経由）
- **外部編集の反映**: `vault/watcher.ts`（`fs.watch` recursive）が変更を検出して該当ファイルを再読込し、インデックスを更新して `vault:changed` IPC を発行します（アプリ自身の書き込みと `.git/` 内部はエコー抑制）
- **再構築**: `rebuildVaultIndex` は vault 全体を走査して `notes` / `folders` / `tags` / `note_tags` / FTS5 を再構築します（起動時と大きな構造変化時に実行）
- **検索**: `searchNotes` は FTS5 trigram（3 文字未満は LIKE フォールバック）。生存ノートのみ返します

## 設定セクション（`settings` 行の JSON）

- `settings` 行（`user_id = 'local'`）の `data` 列は設定 JSON です。`graph` セクションのキーパスは `graph.linkDistance` / `graph.gravity` で、**既定値は 0.6 / 2.0**、許容範囲は `linkDistance` 0.1–2.0（刻み 0.05）/ `gravity` 0–10（刻み 0.1）です
- `storeSettings` は **`graph` セクションだけ深いマージ**します。`{ graph: { gravity } }` のような部分更新では兄弟の `linkDistance` を保持します（他のセクションは従来どおり浅いマージ）
- 値は保存時・読み込み時の両方でクランプ / サニタイズされます。範囲外の値は範囲内へ丸められ、欠落・不正な値は既定値へフォールバックします
- **スキーマ変更・マイグレーションは不要**です。キーは既存の JSON blob の中に収まります

## ノート間リンク（グラフのエッジ）

- ノート間のリンクは**本文中の `[[ウィキリンク]]` だけ**が真実です（`[[target]]` / `[[target|label]]` / `[[target#section]]` / `![[target]]`、いずれもグラフ上は同じ扱い）。frontmatter にも SQLite のスキーマにもリンク用の列・テーブルはありません
- リンクは**派生データで、保存しません**。読み取り専用の `graph:get` IPC がリクエストのたびに `notes.content` を再解析し、`buildGraph`（`apps/electron-vite/src/main/graph/`）でノード / エッジを組み立てます。**スキーマ変更・マイグレーションは不要**で、vault の `.md` が唯一のソース・オブ・トゥルースのままです
- 解決規則は決定的です: (1) `.md` を除いた相対パスの大小文字無視一致（`notes.rel_path` を使用）→ (2) タイトル（ファイル名 stem）の大小文字無視一致。複数一致したときは `rel_path` 昇順 → `id` 昇順の先頭を採用します
- フェンス付きコードブロック（``` / ~~~）とインラインコード（`…`）内の `[[…]]` はリンクとして扱いません
- 未解決リンクと自己リンクは破棄し（ghost ノードは作りません）、同じペアへの複数リンクは 1 本の無向エッジに集約します（重みは持ちません）
- ノードになるのは生存ノート（`deleted_at IS NULL`）だけです。ゴミ箱のノートはグラフに含みません

## ゴミ箱・purge

- ソフト削除 = frontmatter に `deleted` を立てて vault ファイルは残す。`(deleted_at IS NOT NULL)` のインデックス行だけがゴミ箱一覧に載ります
- 復元 = frontmatter から `deleted` を外す。関連する `note_tags` の行は消さないためノート復活とともに再表示されます
- 完全削除（purge）= ファイルと `notes` / 関連 `note_tags` 行を**物理削除**（`purged_at` は使いません）
- 起動時に `sweepExpiredTrash(db, root, settings.trash.retentionDays)` が retention（既定 30 日）を過ぎたゴミノートを自動 purge します
- フォルダ削除は「配下の生存ノートを一括ソフト削除 + `.gitkeep` 削除」で、フォルダ単位のゴミ箱・復元は非目標です

## マイグレーション方針

- `MIGRATIONS` は順序付き SQL 配列で、要素 index + 1 が `PRAGMA user_version` になります（v1: 基本テーブル + FTS5、v2: 変更追跡テーブル、v3: tags/note_tags、v4: `purged_at`、v5: `notes.rel_path`、v6: 同期専用テーブルの DROP）
- `migrate(db)` は現在の `user_version` 以降だけを順に適用します（冪等）。各マイグレーションは `BEGIN` / `COMMIT`、失敗時 `ROLLBACK` 後に例外
- down マイグレーションは用意しません
- **アプリデータの移行（v1 以前の SQLite ノート → vault）** は `vault/migrate.ts` が初回 vault 選択時に frontmatter `id` / `tags` / `deleted` を保持して `.md` へ書き出します。書き出し後は vault が正です

## Git autosave

- `vault/git.ts` は system git（`execFile`）をラップします。`ensureRepo(root)`（未初期化時のみ `git init`）、`gitIsAvailable()` プローブ、author 未設定時のフォールバック identity（`user.name=Note App` / `user.email=note-app@localhost`）
- `vault/service.ts`（vault-service）が vault 変更を 2.5 秒デバウンスして `chore: autosave <YYYY-MM-DD HH:mm:ss>` で auto-commit します（repo の Conventional Commits ガードに適合）。push は v1 対象外です
- `git add -A` で全変更をステージし、`.git` 内部は対象外（git 自身が管理）

## 既知の制約 / スコープ外

- vault をまだ選んでいない初回起動中はオーバーレイ UI が出て vault 選択を促します
- 複数 vault / 同期 / push / git 履歴 UI は対象外（履歴はアプリ外の git ツールで参照）
- フォルダ単位のゴミ箱・復元、ゴミ箱内の編集・プレビュー、バージョン差 UI は対象外
- git 未検出環境ではコミットをスキップ（vault 自体は動作）
- グラフビューは数百ノート程度までを想定します（全ペア反発が O(n²) のため、それ以上は重くなります）
