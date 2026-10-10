# Test report: git-managed local vault migration (M1–M4)

- Date: 2026-10-10
- Plan: `docs/plans/active/2026-10-09-git-local-notes.md`
- Tester: Big Pickle (opencode)
- Scope: `feat/migrate-local` branch (`5711b5b..cc7570d`) — vault layer, save-path switch, git autosave, cloud removal, dead-code sweep, git-availability UI
- Evidence: `docs/evidence/test-2026-10-10-git-local-notes.log`

## Test execution

| Suite / Command                     | Tests   | Passed  | Failed | Skipped | Duration |
| ----------------------------------- | ------- | ------- | ------ | ------- | -------- |
| `./scripts/run-test.sh` (exit 0)    | —       | —       | 0      | 0       | —        |
| `@note-app/keymap` unit             | 37      | 37      | 0      | 0       | —        |
| `@note-app/desktop` unit (15 files) | 194     | 194     | 0      | 0       | —        |
| **Total**                           | **231** | **231** | **0**  | **0**   | —        |

### Desktop breakdown (vault-era files)

| File                             | Tests | Passed | Notes                                                   |
| -------------------------------- | ----- | ------ | ------------------------------------------------------- |
| `vault/vault-repository.test.ts` | 46    | ✓      | 全 mutator（作成/改名/削除/復元/purge/タグ/日付ノート） |
| `vault/vault-store.test.ts`      | 34    | ✓      | スキャン / `resolveWithinVault` / 原子書き込み          |
| `vault/migrate.test.ts`          | 14    | ✓      | 冪等移行・trash/purge 取り扱い                          |
| `vault/vault-index.test.ts`      | 14    | ✓      | 再構築・フォルダ規則・タグ重複排除                      |
| `vault/frontmatter.test.ts`      | 14    | ✓      | parse / serialize・未知キー保持・CRLF/BOM               |
| `vault/watcher.test.ts`          | 8     | ✓      | デバウンス・`.git` 除外・pause/resume                   |
| `vault/vault-service.test.ts`    | 8     | ✓      | auto-commit デバウンス・close 後スキップ                |
| `vault/git.test.ts`              | 5     | ✓      | 実 git バイナリで ensureRepo / commitAll                |
| `vault/vault-import.test.ts`     | 7     | ✓      | 重複スキップ・frontmatter `id` 保持                     |
| `db/repositories.test.ts`        | 16    | ✓      | 読み取り専用 API（raw SQL シード）                      |
| `db/schema.test.ts`              | 4     | ✓      | v5 `rel_path` / v6 DROP                                 |
| `db/settings-model.test.ts`      | 5     | ✓      | `vault.path` マージ                                     |
| `import-export.test.ts`          | 2     | ✓      | export のみ（import 削除後）                            |
| renderer lib tests               | 17    | ✓      | markdown-commands / note-title                          |

## Coverage

- Statement: not measured this run (coverage runner available but not part of `run-test.sh`)
- Branch: not measured
- Function: not measured
- Notes: vault 層の全 9 ファイルにテストがあり、新機能（frontmatter / store / index / migrate / import / git / watcher / service / repository）は直接カバー。removed cloud 層（sync-engine / sync-store / auth-client）はテストごと削除済み

## Failure analysis

| Test                                          | Error                                                         | Root cause                                                                                                           | Proposed fix                                                                                              |
| --------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `vault-service.test.ts > ignores .git writes` | 12s waitFor timeout（1 回のみ、`run-test.sh` 前の単発実行時） | macOS `fs.watch` recursive の既知 flake（高負荷時に初回イベントが遅延）。同一現象は `898c419` / `534379f` で緩和済み | 単体再実行・全体再実行とも green。flake 緩和の追加対応は `534379f` の helper パターンの延長として継続観察 |
| （run-test.sh 本実行）                        | なし                                                          | —                                                                                                                    | —                                                                                                         |

補足: `run-test.sh` の実行ログには `[vault-service] auto-commit failed: GitError: refs/heads/main does not point to a valid object!` の stderr が出力されるが、これは「commit 後すぐ close して refs が不安定になる」テストケースの**想定内**ログで、対応するテスト（`does not commit a pending change after close`）自体は green。テスト失敗ではない。

## Regression checks

| Previously broken behavior                                            | Status | Evidence                                                                   |
| --------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------- |
| watcher / vault-service テストの macOS flake（`898c419` / `534379f`） | Green  | 194/194（全体 2 回実行とも green。flake 発生は load 時のみで再実行で解消） |
| 論理削除 + リストア（phase1 プラン由来）                              | Green  | `vault-repository.test.ts` の trash / restore 群                           |
| タグ / daily note 機能（`a715bcd`）                                   | Green  | vault-repository 46 件 + settings-model 5 件                               |
| dead-code 掃除（slice 14）後の読み取り API                            | Green  | `repositories.test.ts` 16 件（raw SQL シード）                             |

## Test gaps

- **E2E なし**: notes.db 削除 → vault からの完全復元、外部エディタ編集 → UI 更新の統合確認は Electron E2E ハーネスが未導入のため未検証（unit の `rebuildVaultIndex` / watcher で担保）
- **git 無し環境の実機テストなし**: `isGitAvailable` は `git.ts` のモックで検証。実バイナリ削除環境での起動確認は手動
- **preload / IPC ハンドラの直接テストなし**: `index.ts` の IPC ハンドラは Electron 依存でユニット対象外（既存方針）。型は `index.d.ts` + typecheck で貫通
- coverage 計測は未実行（必要な場合 `vitest --coverage` を追加実行）

## Verdict

- Pass: **231 / 231 tests green**（`run-test.sh` exit 0、desktop 194 + keymap 37）
- Fail: なし
- Blocked: なし
