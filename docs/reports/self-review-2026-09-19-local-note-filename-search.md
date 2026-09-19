# Self-review report: ローカルノートのファイル名検索

- Date: 2026-09-19
- Plan: docs/plans/active/2026-09-19-local-note-filename-search.md
- Reviewer: opencode (inline — reviewer subagent unavailable)
- Scope: `git diff d324de2..HEAD`（検索機能の実装差分）

## Evidence reviewed

- `src/main/note-search.ts`（新規）: `flattenNoteFiles` / `matchesNoteQuery` / `toSearchResults` / `searchNoteFiles` / `MAX_SEARCH_RESULTS`
- `src/main/index.ts`: `search-notes` IPC ハンドラ（空 query / 空 folderPath ガード、`readDirectoryTree` 再利用）
- `src/preload/index.ts` / `index.d.ts`: `searchNotes` API と `NoteSearchResult` 型
- `src/renderer/src/App.tsx`: searchQuery / searchResults state、200ms デバウンス検索（キャンセル + 失敗時クリア）、`Cmd/Ctrl+F` フォーカス
- `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx`: 検索入力・クリア・結果リスト・0 件表示・`Esc` クリア
- `NoteSidebar.stories.tsx` / `mock-data.ts`: ストーリーとフィクスチャ

## Findings

| Severity | Area               | Finding                                                                          | Evidence                                              | Recommendation                                                                                                     |
| -------- | ------------------ | -------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| INFO     | null-safety        | 検索失敗時に古い結果が残る可能性                                                 | App.tsx の debounce 内 `.then` のみで `.catch` が無い | `.catch` を追加し失敗時に結果をクリア（**対応済み**: `fix(search): clear stale results on search failure` で適用） |
| INFO     | unnecessary-change | `index.d.ts` の既存 `createFolder` / `gitDiff` シグネチャが oxfmt により整形変更 | `git diff d324de2..HEAD -- src/preload/index.d.ts`    | プロジェクトのフォーマッタ（oxfmt）由来で `format:check` 要求のため許容（据え置き）                                |
| INFO     | maintainability    | debounce 200ms がマジックナンバー                                                | App.tsx debounce effect                               | 既存コードのインライン値スタイルと一致しているため現状を許容                                                       |

## Positive notes

- main 側のロジックを純関数に分離し、`readDirectoryTree` を再利用して走査ロジックの重複を回避。
- `matchesNoteQuery` が空文字を false にする防御的なガードを持つ。
- デバウンス effect はキャンセルフラグと timeout クリアで古い応答の混入を防止。
- 結果は path 昇順 + 上限 200 で決定論的。IPC ペイロードも保護。
- Storybook の play テストで表示・クリック・入力・`Esc` クリアを自動検証。
- `preventDefault` + ref の存在チェックにより `Cmd/Ctrl+F` が Electron の find と衝突しない。

## Tech debt identified

| Debt item                          | Impact                  | Why deferred                              | Trigger to pay down        | Related plan/report                               |
| ---------------------------------- | ----------------------- | ----------------------------------------- | -------------------------- | ------------------------------------------------- |
| 結果リストの一致部分ハイライトなし | UI 上の発見性がやや低い | MVP のスコープ外（計画の Open questions） | 利用者からの要望が出たとき | 2026-09-19-local-note-filename-search plan / spec |

## Recommendation

- Merge: **Yes**（blocking findings なし。INFO 3 件は対応済み or 既存スタイルとの整合による許容）
- Follow-ups: 一致ハイライト（任意）、検索の Node 単体テスト基盤（現状 Storybook のみ）
