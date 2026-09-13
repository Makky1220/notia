# Test report: ノートサイドバーの重複キー警告を修正する

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-note-sidebar-unique-keys.md
- Tester: test (inline — tester サブエージェントは opencode 環境で利用不能のためインライン実行)
- Scope: `git diff 3db5b4c..HEAD` (renderer キー生成 + テスト、vitest include)
- Evidence: `docs/evidence/test-2026-09-13-note-sidebar-unique-keys.log`

## Test execution

| Suite / Command | Tests | Passed | Failed | Skipped | Duration |
| --------------- | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-test.sh` (vitest, node env) | 15 | 15 | 0 | 0 | ~0.3s |
| — main-process (既存: settings/repo/importer/migration) | 12 | 12 | 0 | 0 | — |
| — treeNodeKey (新規) | 3 | 3 | 0 | 0 | — |

`run-test.sh` は typecheck / lint / test の変更言語スコープで連続実行され、全てパス (evidence log 末尾 `==> All verifiers passed.`)。

## Coverage

- Statement: 網羅性レポートはプロジェクト未導入 (vitest のみ)。変更対象の `treeNodeKey` は全分岐 (type 分離・数値 id) を 3 テストでカバー
- Branch: `treeNodeKey` に分岐なし (単純テンプレート文字列)
- Function: `treeNodeKey` 100% (3/3 ケース)
- Notes: キー一意性の本質ケース (folder/file 同 id) と安定性を決定的に検証

## Failure analysis

| Test | Error | Root cause | Proposed fix |
| ---- | ----- | ---------- | ------------ |
| (none) | - | - | - |

## Regression checks

| Previously broken behavior | Status | Evidence |
| -------------------------- | ------ | -------- |
| 既存の settings / DB 系テストの回帰なし | Pass | 12/12 パス (main-process) |
| 型・リンタによる回帰なし | Pass | `run-test.sh` 内 typecheck/lint もパス (pre-existing `migrate.ts` warning のみ) |

## Test gaps

- 実 UI (React reconciliation) で警告が出ないことのブラウザテストは未実施。環境依存のため、純関数の一意性テスト + 構造保証で代替 (verify 報告参照)。Storybook playwright テスト追加は今回スコープ外

## Verdict

- Pass: 15/15 (5 files)
- Fail: none
- Blocked: none

## Re-run (cycle 2, after cross-review ACTION_REQUIRED `296564a`)

| Suite / Command | Tests | Passed | Failed | Skipped |
| --------------- | ----- | ------ | ------ | ------- |
| `./scripts/run-test.sh` (vitest, node env) | 19 | 19 | 0 | 0 |
| — treeNodeKey (拡張後) | 7 | 7 | 0 | 0 |

- 追加ケース: `it.each([0, -1, 1])` の横断型キー差、既知 type (`folder`/`file`) 全数での接頭辞非混在、安定性
- 既存 main-process 12 件の回帰なし
- 型・リンタもパス (pre-existing `migrate.ts` warning のみ)
- Verdict: Pass (19/19)