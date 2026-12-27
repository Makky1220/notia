# Walkthrough: タグ入力・サイドバーTagsパネル・タグ整理

- Date: 2026-12-27
- Branch: `feat/tag-input-and-sidebar-panel`
- Commit: `276706e`
- Diff: 14 files, +459 / -384（初回作成時点）

## 1. エディタのタグ入力

- 旧: タグ未付与時に `<select>` と追加ボタン、付与済みタグはチップ表示
- 新: チップの隣に常設の ghost テキスト入力 `Add tag…`（`aria-label="Add tag"`）を表示
  - Enter で確定。既存タグは大文字小文字を無視して一致、未知の名前は `createTag` で作成して `setNoteTags` で付与
  - 入力中は未付与の既存タグを候補として listbox 表示
  - ArrowUp / ArrowDown / Enter / Escape / クリックで操作、IME 変換中の Enter は無視
  - plus アイコンは非表示
- 変更ファイル: `MarkdownEditor.tsx`, `MarkdownEditor.stories.tsx`, `App.tsx`

## 2. サイドバーの Tags パネル

- 上部タブから `tags` を削除し、file / calendar / trash の3タブに
- file タブのノート一覧の下、フッターの上に折り畳み可能な `Tags` ヘッダーを追加
  - ヘッダー: chevron、ラベル、タグ件数バッジ
  - 展開時: 既存 `TagList` を `max-h-[45vh]` のスクロール領域に表示
  - 既定は折り畳み、`localStorage` の `notia.tagsPanel.collapsed` に保存
  - Storybook から開閉状態を制御できるよう `App.tsx` で状態を保持
- 変更ファイル: `NoteSidebar.tsx`, `NoteSidebar.stories.tsx`, `App.tsx`

## 3. タグ管理UIの整理

- タグ追加の入力欄・ボタンを `TagList` から削除（追加はノートエディタのみ）
- `Untagged` 行と関連する `isUntaggedView` / `untaggedCount` / `onShowUntagged` を削除
  - タグ絞り込み一覧のヘッダーと空状態はタグフィルタ専用に簡略化
- 変更ファイル: `TagList.tsx`, `TagList.stories.tsx`, `NoteSidebar.tsx`, `App.tsx`, `tag-view.ts`, `README.md`

## 4. 未使用タグの自動削除

- 不変条件: どのノートにも付いていないタグは DB の `tags` 行と `.notia/tags.json` の両方から消す
- 実装:
  - `tag-meta.ts`: `pruneTagRegistry(root, keepIds)` を追加。`mergeTagSummaries` は DB 行がない登録簿エントリを無視
  - `vault-repository.ts`: `pruneUnusedTags(db, root)` を追加
    - `setNoteTags`: 変更後に DB の孤立タグ行を削除し、登録簿を pruning
    - `purgeNote`: ノートと `note_tags` を削除した後に pruning
  - `vault-index.ts`: `rebuildVaultIndex` でノートが実際に持つタグ ID 集合を収集し、登録簿を pruning
- 変更ファイル: `tag-meta.ts`, `vault-repository.ts`, `vault-index.ts`, 各テスト

## 5. テスト・検証

- 単体: 43 files / 592 tests pass
- Storybook interaction: 3 files / 39 tests pass
- `typecheck:desktop`, `fmt --check`, `lint` pass
- 証跡: `docs/evidence/verify-2026-12-27-tag-input-and-sidebar-panel.log`, `docs/evidence/storybook-2026-12-27-tag-input-and-sidebar-panel.log`

## 6. レビュー観点

- `createTag` 直後は一時的に未使用タグが存在するが、後続の `setNoteTags` で付与される前提。失敗時は次回の pruning で消える
- ゴミ箱内のノートだけが持つタグは `note_tags` リンクがあるため保持（復元時にタグが戻る）
- IME 中の Enter と候補キーボード操作の競合がないこと
- `tags.json` の pruning が `.notia/` 監視の通知ループを起こさないこと（`affectsIndex` で再構築されない既存設計に依存）
