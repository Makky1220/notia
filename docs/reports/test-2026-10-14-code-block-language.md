# Test report: コードブロックの言語別バッジ表示と言語別補完

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Tester: big-pickle（opencode）
- Scope: `d5bef6520016ddc986bfb6d22a2bac6c718abed8..HEAD`
- Evidence: `docs/evidence/test-2026-10-14-code-block-language.log`

## Test execution

| Suite / Command                                        | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------------------ | ----- | ------ | ------ | ------- | -------- |
| `pnpm exec vitest run` (unit + storybook プロジェクト) | 393   | 393    | 0      | 0       | ~5.6s    |
| `code-language.test.ts`                                | 13    | 13     | 0      | 0       | —        |
| `code-block-completion.test.ts`                        | 5     | 5      | 0      | 0       | —        |

## Coverage

- Statement: 不明（設定ファイルには閾値・reporter の明示設定は未確認）
- Branch: 不明
- Function: 不明
- Notes: coverage レポーターは vitest.config.ts の設定による（text/html 等が有効なら run-test.sh で出力）。

## Failure analysis

| Test     | Error | Root cause | Proposed fix |
| -------- | ----- | ---------- | ------------ |
| （なし） | —     | —          | —            |

## Regression checks

| Previously broken behavior                                       | Status  | Evidence                                    |
| ---------------------------------------------------------------- | ------- | ------------------------------------------- |
| `EmojiCompletion` / `EmojiCompletionNoMatch` の絵文字補完        | passing | `vitest run` 実行結果・ストーリーテスト通過 |
| `LivePreview` / `LivePreviewTaskCheckbox` のライブプレビュー挙動 | passing | ストーリーテスト通過                        |
| 既存単体テスト（271 → +5 の新規分含め 285 unit?）の回帰          | passing | 総 393 tests 全 pass                        |

## Test gaps

- 実機 Electron でのプレビュー/エディタ実動作は未実施（Storybook ブラウザテストで代替）
- `mermaid` ブロックでヘッダーが出ないことの目視確認は未実施（実装上 `lang==='mermaid'` 早期返却で保証）

## Verdict

- Pass: yes
- Fail: no
- Blocked: no

全テスト通過。新規追加テストはコード言語マッピングの正規化・エイリアス・未知言語フォールバック・フェンス判定・委譲補完の動作を網羅。
