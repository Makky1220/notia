# Test report: 単一パッケージ化リファクタと cross-review 指摘対応

- Date: 2026-10-11
- Plan: N/A（オペレーター主導のアドホック作業）
- Tester: Big Pickle (opencode, メインコンテキスト)
- Scope: `refactor/single-package` の `main..HEAD`（`c4f548d`, `26957ea`, `32a0f7c`）
- Evidence: `docs/evidence/test-2026-10-11-single-package.log`

## Test execution

| Suite / Command                            | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------ | ----- | ------ | ------ | ------- | -------- |
| `pnpm run test`（vitest `--project unit`） | 236   | 236    | 0      | 0       | 3.96s    |
| `pnpm run typecheck`                       | —     | Pass   | 0      | —       | —        |
| `pnpm run lint`                            | —     | Pass   | 0      | —       | —        |
| `pnpm run build`                           | —     | Pass   | 0      | —       | —        |

Test Files: 18 passed (18)。

## Coverage

- Statement: 未計測（`--coverage` なし）
- Branch: 未計測
- Function: 未計測
- Notes: モノレポ時点の 17 files / 231 tests から、`src/shared/alias-wiring.test.ts` 追加で 18 files / 236 tests に増加。既存テストの回帰なし。

## Failure analysis

| Test | Error | Root cause | Proposed fix |
| ---- | ----- | ---------- | ------------ |
| —    | なし  | —          | —            |

## Regression checks

| Previously broken behavior                                 | Status   | Evidence                                                           |
| ---------------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| `#shared/keymap` への import 置換（旧 `@note-app/keymap`） | 維持     | typecheck + unit + build green、`@note-app/keymap` 残存 0          |
| テーマ plugin manifest を TS root と誤認（L1）             | 解消     | `is_npm_manifest` テスト（一時ツリー、data-only → root にしない）  |
| electron-builder の repo メタ同梱（M1）                    | 解消     | `--dir` パッケージの asar 走査（repo メタ 0 件）                   |
| `#shared` エイリアス配線ドリフト（L4）                     | 監視開始 | `src/shared/alias-wiring.test.ts` が 5 設定の登録を検証（5 tests） |

## Test gaps

- 新規テストは配線ガード 5 件のみ。アプリ実行時挙動の変更は本レンジにないため、追加の統合テストは不要と判断。
- Electron 実機起動 / Storybook interaction test / フル公証パッケージは未実行（verify report の Coverage gaps 参照）。

## Verdict

- Pass: 全 236 tests green、typecheck / lint / build green
- Fail: なし
- Blocked: なし
