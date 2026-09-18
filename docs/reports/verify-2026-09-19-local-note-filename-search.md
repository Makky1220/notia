# Verify report: ローカルノートのファイル名検索

- Date: 2026-09-19
- Plan: docs/plans/active/2026-09-19-local-note-filename-search.md
- Verifier: opencode (inline — verifier subagent unavailable)
- Scope: `feat/local-note-filename-search`（base `d324de2` との差分）
- Evidence: `docs/evidence/verify-2026-09-19-local-note-filename-search.log`（gitignored）

## Spec compliance

| Acceptance criterion                                         | Status                | Evidence                                                                                                                                                  |
| ------------------------------------------------------------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search-notes` が `.md` のみ対象に case-insensitive 部分一致 | Verified (inspection) | `note-search.ts: flattenNoteFiles`（`readDirectoryTree` は `.md` のみ）/ `matchesNoteQuery` で lower-case `includes`                                      |
| 除外ディレクトリ配下を含めない                               | Verified (inspection) | `readDirectoryTree` を再利用（`index.ts` の `EXCLUDED_DIRS`）                                                                                             |
| 上限 200・`{ name, path, folder }` を返す                    | Verified (inspection) | `MAX_SEARCH_RESULTS=200`, `toSearchResults` の `slice(0, limit)` / `relative()` で `folder` 算出                                                          |
| 入力は New note 左横・結果リストがツリーを置換               | Verified              | `NoteSidebar.tsx`: `isSearching ? 結果リスト : ツリー`、Stories: SearchResults / SearchTyping                                                             |
| 0 件時に空状態表示                                           | Verified              | `SearchEmpty` ストーリーで "No matching notes" を assert（Storybook テスト 7 件通過）                                                                     |
| 結果クリックでノートが開く（タブ再利用）                     | Verified              | クリックで `onSelectNote({...type:'file'})` → 既存ツリー選択と同一ハンドラ（`SearchResults` play で `onSelectNote` 呼び出しを assert）                    |
| `Cmd/Ctrl+F` で検索入力にフォーカス                          | Likely but unverified | `App.tsx` keydown effect（`preventDefault` + `focus`/`select`）。Storybook 未カバー、実 vault 手動スモークが必要                                          |
| `Esc` / クリアでツリー表示に戻る                             | Verified              | `SearchEscapeClears` ストーリー + クリアボタン（クリックで `onSearchQueryChange('')`）                                                                    |
| Storybook 検索インタラクションテスト通過                     | Verified              | `npx vitest run` 17 files / 66 tests passed（NoteSidebar 7 含む）                                                                                         |
| `lint` / `format:check` / `build` 成功                       | Partially verified    | lint `oxlint` ✓ / build（typecheck + electron-vite）✓ / `format:check` は**既存 10 ファイル**（PR 未変更）で失敗し、今回追加分 2 ファイルは修正済みで合格 |

## Static analysis

| Command                                                                  | Result              | Notes                                                                                           |
| ------------------------------------------------------------------------ | ------------------- | ----------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh`（oxlint + tsc --noEmit, changed scope） | pass                | 0 errors                                                                                        |
| `pnpm run lint`                                                          | pass                | oxlint 0 issues                                                                                 |
| `pnpm run build`                                                         | pass                | typecheck + electron-vite build 成功                                                            |
| `pnpm run format:check`                                                  | fail (pre-existing) | 10 ファイルは PR 外の既存ドリフト（archive/reports/yml）。今回の新規 md 2 件は oxfmt で整形済み |

## Documentation drift

| Doc / contract                                  | In sync? | Notes                                      |
| ----------------------------------------------- | -------- | ------------------------------------------ |
| spec ↔ plan                                     | ✓        | 着手要件・受け入れ基準が一致               |
| AGENTS.md                                       | ✓        | コマンド・規約に変更なし                   |
| README                                          | ✓        | 検索手順の明記不要（plan で合意済み）      |
| `NoteSearchResult` / `api.searchNotes` contract | ✓        | `index.d.ts` / `index.ts` / preload が一致 |

## Observational checks

- 実 vault での手動スモークは未実施（ヘッドレス環境のため）。GUI 起動時に「入力→結果→クリックでノートオープン」の確認が必要。
- UI 表示は Storybook のストーリー一式で静的検証。

## Coverage gaps

- 純ロジック（`flattenNoteFiles` / `matchesNoteQuery` / `toSearchResults`）の Node 単体テスト基盤が無い（plan 記載の既知ギャップ）。
- `Cmd/Ctrl+F` と実 IPC（`search-notes` 経由の Linux/macOS 実 vault 走査）は自動テスト未カバー。
- `format:check` の全体グリーン化（既存ドリフト 10 件）は本 PR スコープ外。

## Verdict

- Verified: 受け入れ基準 8/10（Storybook・型・lint・build で裏付け）
- Partially verified: `format:check`（新規ファイルは合格、リポジトリ全体は既存ドリフトで不合格）
- Likely but unverified: `Cmd/Ctrl+F` 実挙動、実 vault IPC 走査（手動スモーク待ち）
