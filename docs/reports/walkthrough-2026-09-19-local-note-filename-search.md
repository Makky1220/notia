# Walkthrough: ローカルノートのファイル名検索

- Date: 2026-09-19
- PR: feat/local-note-filename-search

## 全体像

ファイル名の case-insensitive 部分一致検索を file タブの操作バーに追加。main プロセスが既存の `readDirectoryTree` を再利用して vault を走査し、結果はフラットリストでツリーを置換する。renderer 側は 200ms デバウンス + 失敗時クリア、`Cmd/Ctrl+F` でフォーカス。

## 変更ファイル

### main プロセス

- `src/main/note-search.ts`（新規）
  - `flattenNoteFiles` / `matchesNoteQuery` / `toSearchResults` / `searchNoteFiles`
  - `MAX_SEARCH_RESULTS = 200`。path 昇順でソートし上限適用
- `src/main/index.ts`
  - `search-notes` IPC ハンドラ追加（空 query / 空 folderPath は `[]`）

### preload

- `src/preload/index.d.ts` / `index.ts`
  - `NoteSearchResult { name; path; folder }` / `searchNotes(folderPath, query)`

### renderer

- `src/renderer/src/App.tsx`
  - `searchQuery` / `searchResults` / `searchInputRef` state
  - デバウンス検索 effect（200ms、キャンセル + 失敗時 `[]`）
  - `Cmd/Ctrl+F` keydown effect（`preventDefault` + focus/select、入力マウント時のみ）
- `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx`
  - 操作バー左端に検索入力 + クリアボタン。`Esc` でクリア
  - `isSearching`（trim 後非空）の間は結果リスト、それ以外は既存ツリー
  - 結果クリックで `onSelectNote({...type:'file'})`（タブ再利用）
- `mock-data.ts` / `NoteSidebar.stories.tsx`
  - `mockSearchResults`、`StatefulSidebar` + 検索 4 ストーリー

### docs

- spec / plan / self-review / verify / test / cross-review triage レポート一式

## 設計判断

- **走査は main**: `search-notes` は毎クエリ `readDirectoryTree` で再走査。デバウンス + 上限 200 でコストは限定。
- **状態は App**: データ/IPC 所有を App に集中（既存パターン踏襲）。
- **ロジック分離**: 純関数に分離し Storybook のフィクスチャで UI を検証。

## 確認の仕方

1. `npx vitest run` — 17 files / 66 tests pass（検索 4 ストーリー含む）
2. 実 smoke: アプリ起動 → file タブ → `Cmd/Ctrl+F` → 部分一致入力 → 結果クリックでノートが開く → `Esc` でツリーに戻る
