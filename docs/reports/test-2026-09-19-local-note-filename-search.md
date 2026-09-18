# Test report: ローカルノートのファイル名検索

- Date: 2026-09-19
- Plan: docs/plans/active/2026-09-19-local-note-filename-search.md
- Tester: opencode (inline — tester subagent unavailable)
- Scope: `feat/local-note-filename-search` のビヘイビア（vitest + Storybook play）
- Evidence: `docs/evidence/test-2026-09-19-local-note-filename-search.log`

## Test execution

| Suite / Command                                | Tests | Passed | Failed | Skipped | Duration |
| ---------------------------------------------- | ----- | ------ | ------ | ------- | -------- |
| `npx vitest run`（全 .stories.tsx / 17 files） | 66    | 66     | 0      | 0       | 6.44s    |
| うち `NoteSidebar.stories.tsx`（検索系含む）   | 7     | 7      | 0      | 0       | —        |

- 内訳（NoteSidebar）: FileTab / GitTab / EmptyTree（回帰）+ SearchResults / SearchEmpty / SearchTyping / SearchEscapeClears（新規）
- `./scripts/run-test.sh` は「script not defined」でテストを実行しないハーネスの限界のため、vitest を直接実行（evidence ログ参照）。

## Coverage

- Statement/Branch/Function: 計測なし（vite-plugin 未導入）
- Notes: UI ビヘイビアは Storybook play でカバー。`note-search.ts` の純ロジック（flatten / matches / toSearchResults）は Node テスト基盤が無いため Storybook 経由 + 手動スモークで担保（plan 記載の既知ギャップ）。

## Failure analysis

| Test | Error | Root cause | Proposed fix |
| ---- | ----- | ---------- | ------------ |
| なし | —     | —          | —            |

## Regression checks

| Previously broken behavior                                             | Status   | Evidence                                   |
| ---------------------------------------------------------------------- | -------- | ------------------------------------------ |
| 既存ツリー表示・タブ切り替え・空ツリー（FileTab / GitTab / EmptyTree） | Pass     | 全 66 テスト通過の一部として継続グリーン   |
| 巻き戻し前の Turso/Drizzle 機能                                        | 該当なし | 対象外（本機能追加前の状態で構造移動なし） |

## Test gaps

- main 側 `searchNoteFiles` 純ロジックの単体テスト（Node vitest プロジェクト未導入）
- `Cmd/Ctrl+F`（ブラウザ/Electron レベルのグローバル keydown）の自動カバレッジ
- 実 vault での IPC 走査（手動スモーク要、ヘッドレス環境のため本セッションでは未実施）

## Verdict

- Pass: **Yes**（66/66 グリーン、回帰なし、blocking な失敗なし）
- Fail: なし
- Blocked: なし
