# Walkthrough: note tags

- Date: 2026-09-26
- Plan: `docs/plans/active/2026-09-26-note-tags.md`
- Branch: `feat/note-tags` (base `9a6c768`)
- Size: 35 files, +2909 / −59

## What changed

ノートに「タグ」を付与できる機能を、フォルダとは独立した平坦な分類軸として追加しました。ローカル
SQLite・同期プロトコル・サーバー・UI まで一貫して実装しています。

- **データモデル**: `tags` / `note_tags` テーブルを追加し `SCHEMA_VERSION` を 2 → 3 に。
  `note_tags.id` は `${noteId}:${tagId}` の client 生成複合 id で、デバイス間で安定します
- **リポジトリ**: タグ CRUD（名前は trim + 空白畳み込み、比較は `COLLATE NOCASE`）、
  `setNoteTags` の set 差分、`listNotesByTag` の OR フィルタ。すべての mutator が outbox に enqueue
- **同期**: `tag` / `note_tag` を独立した 2 エンティティとして追加。`updated_at` の LWW、
  `deleted_at` tombstone、サーバー側は全クエリを `user_id` でスコープ
- **未知 entity の明示的 reject**: 기존 `isValidRow` の silent drop（クライアントが outbox を消して
  データ損失になる既存ハザード）を `UnknownEntityError`（HTTP 400）へ置き換え
- **pull 経路の forward compatibility**: 未知 entity は skip し、`nextSeq` が進まず同じ change を引き直す無限リトライを回避
- **UI**: サイドバーに 3 つ目の「タグ」タブ（複数選択 + OR 絞り込み + 解除バー）、
  `TagList` コンポーネント（作成 / 改名 / 削除）、エディタにタグのチップ行
- **テスト基盤**: `package.json` に `test` script を追加し、unit + backend が CI で走るように
- **ドキュメント**: README（Storage / Tags / Sync / commands / Architecture）、
  新規 `docs/architecture/data-model.md`

## Key files to read first

| ファイル                                                 | 役割                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| `docs/architecture/data-model.md`                        | 全体のデータモデルと同期契約（新規。最初に見る）                       |
| `docs/plans/active/2026-09-26-note-tags.md`              | 計画と Deviations（実装中にずれた点の記録）                            |
| `src/main/db/repositories.ts`（Tags 節）                 | タグのドメインロジック。命名・重複规则的の単一情報源                   |
| `src/main/sync/sync-store.ts`                            | entity ごとの snapshot / LWW / 適用。`unknownEntity` の exhaustiveness |
| `backend/src/sync.ts`                                    | server 側の entity dispatch、`user_id` 分離、未知 entity の reject     |
| `src/renderer/src/App.tsx`（タグ関連）                   | state、`onSyncTagsChanged` 購読、フィルタの stale 応答ガード           |
| `src/renderer/src/components/layout/TagList/TagList.tsx` | 新規 UI コンポーネント                                                 |

## Main control flow

**ローカル編集 → 同期**: `App.tsx` が `window.api.setNoteTags` を呼ぶ → `repo.setNoteTags` が set 差分を
計算して変更分だけ `enqueueChange` → 2.5 秒 debounce で `pushInternal` が outbox を行-column 化 →
Worker が `changes` に seq を採番。

**リモート反映 → UI**: pull が `applyChanges` で各 change を適用 → 影響ノート id を集めて
`sync:tags-changed` を broadcast → `App.tsx` が `listTags` / `getNoteTags` を再取得してサイドバーと
チップを更新。`tag` 行の適用の場合は `listNoteIdsByTag` でリンク先ノートを解決するので、遠隔
リネームや削除でも開いているノートのチップが追従します。

**絞り込み**: `selectedTagIds` → `listNotesByTag`（OR）→ `tagFilteredNotes`。-tag 選択中は file タブの
リスト領域が結果で置き換わり、"Clear tag filter" バーで解除できます。取得は request-id ref で古い
応答を破棄します。

## Risky code paths

- **LWW と tombstone の相互作用**: `shouldApplyRemoteRow` → `applyRemoteRow` の順序。`deleted_at` が
  付いた行が `updated_at` で勝つかどうかは既存の note/folder と同じ規則です
- **同名タグ**: `tags` に `UNIQUE(name COLLATE NOCASE)` が無く、LWW は id 主体。ローカル操作
  （create の upsert / rename の conflict 拒否）は守っていますが、**同期経由で同名タグが 2 件できる
  可能性は残ります**。解決には製品的な判断（マージ / 拒否 / 別名表示）と v4 migration が必要です
- **デプロイ順序**: Worker を先にデプロイしないと、旧 Worker が tag 行を silent drop します
  （現在は 400 で明示拒否されるため outbox は保持される）
- **`migrate()` の down migration 不在**: 意図的です（`CREATE TABLE` 前提の設計）

## What a human reviewer should pay special attention to

1. **`applyChanges` の未知 entity skip**（`sync-engine.ts`）。`META_SERVER_SEQ` を進める前に落とすので、
   落ちた change は二度と取られません。現時点で対象は「クライアントが知らないエンティティ」のみの
   ため実害はありませんが、意図が仕様と合っているかを確認してください
2. **`renameTag` の conflict 拒否**。同名 live タグがあれば `null` を返し、UI は汎用の失敗表示に
   なります（ 이유の区別はしない設計）
3. **`App.tsx` のタグフィルタ優先順位**（tag filter > search > tree）と file タブの解除バー
4. **`note_tags` の孤児行**。ノート削除後もリンク行は残ります（復元時に再紐付く）
5. **Storybook の 3 件の失敗**は本 PR とは無関係の既存 red です（base で再現確認済み）

## Known limitations

- 実際の Turso / 2 アカウント E2E は未実施（プランで Non-goal）。サーバ契約テストは
  in-memory `libsql` に対して実行しています
- レンダラーの unit test は無く、UI は Storybook `play()` とコードレビューでのみ確認
- 一連の flow story（タグ CRUD → フィルタ → チップ割り当て）は未実装
- 既知の `changes LIMIT 1000` の pull 窓は未修正
- 詳細は `docs/tech-debt/2026-09-26-note-tags.md` と各レポート（self-review / verify / test /
  cross-review triage）を参照
