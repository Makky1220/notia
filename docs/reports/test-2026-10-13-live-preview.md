# Test report: ライブプレビュー（エディタ内インライン描画 + 設定トグル）

- Date: 2026-10-13
- Plan: `docs/plans/active/2026-10-13-live-preview.md`
- Tester: Big Pickle（opencode、メインコンテキスト。`tester` subagent が本 harness に存在しないため inline fallback）
- Scope: `feat/live-preview` の `main..HEAD`（設定モデル + 設定 UI + ライブプレビュー本体 + story）
- Evidence: `docs/evidence/test-2026-10-13-live-preview.log`

## Test execution

| Suite / Command                                                     | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------------------------------- | ----- | ------ | ------ | ------- | -------- |
| unit project（`vitest --project unit`）                             | 271   | 271    | 0      | 0       | 3.94s    |
| storybook project（`vitest --project storybook`）                   | 106   | 106    | 0      | 0       | 5.21s    |
| うち新規 `live-preview.test.ts`                                     | 14    | 14     | 0      | 0       | —        |
| うち新規 `settings-model.test.ts` 追加分                            | 4     | 4      | 0      | 0       | —        |
| うち新規 `Editor.stories` `LivePreview` / `LivePreviewTaskCheckbox` | 2     | 2      | 0      | 0       | —        |
| うち新規 `SettingsModal.stories` `LivePreviewEnabled`               | 1     | 1      | 0      | 0       | —        |

補足: full `./scripts/run-verify.sh`（`HARNESS_VERIFY_MODE=all`）も exit 0（unit 271）。
1 回だけ `vault-service.test.ts > ignores .git writes` が並列実行時にタイムアウトしたが、
単体実行では 3/3 pass の既存 flaky（本 diff 非対象、tech-debt 化済み）。

## Coverage

- Statement: 数値カバレッジは未計測（カバレッジ計測ツール未導入）。テストは対象関数を直接実行。
- Branch: `live-preview.test.ts` は装飾ビルダーの分岐（見出し/強調/打ち消し/インラインコード/
  リンク/番号付き・箇条書きリスト/タスク/引用/コードフェンス/画像/アクティブ行）を網羅。
- Function: `buildLivePreviewDecorations`（公開純粋関数）、`mergeEditorSettings`
  （`mergeSettings` 経由）、`SettingsModal` / `Editor` の interaction。
- Notes: `buildLivePreviewDecorations` を純粋関数としてエクスポートしたため、`EditorView`/
  ブラウザなしの node 環境で装飾出力（置換レンジ・mark クラス・widget 種別）を検証できる。

## Failure analysis

| Test     | Error | Root cause | Proposed fix |
| -------- | ----- | ---------- | ------------ |
| （なし） | —     | —          | —            |

## Regression checks

| Previously broken behavior                   | Status | Evidence                                                                                                          |
| -------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------- |
| livePreview OFF で従来の CodeMirror 表示     | Pass   | 既定 `false`。既存 `Editor` story（`EmojiCompletion` / `EmojiCompletionNoMatch` / `TransparentGutter` 等）が pass |
| 既存 unit スイート（設定・キーマップ等）     | Pass   | unit 271 passed（`KEYMAP_ACTIONS` 17 のまま、キーマップ変更なし）                                                 |
| 既存 `Preview`（split 右ペイン）描画         | Pass   | `Preview.tsx` / rehype パイプラインは未変更（diff 非対象）                                                        |
| `settings` の他フィールドが merge で壊れない | Pass   | `settings-model.test.ts` "does not disturb the other settings"                                                    |

## Test gaps

- トグル切替時のビュー再マウント有無・カーソル位置/undo 履歴保持は自動テスト未実施
  （`Compartment` 再構成で `key` 不変、コード上は担保）。
- 日本語 IME 変換中の装飾再計算、巨大ノートの入力応答は未計測。
- Electron 実機（ライトテーマ、split 両ペイン）での目視は未実施。
- リンクの `title`（ホバー URL 表示）は非実装のためテスト対象外（plan Deviations 参照）。

## Verdict

- Pass: unit 271 / storybook 106（新規 14 + 5 + 3 を含む）。`run-verify.sh` exit 0。
- Fail: なし。
- Blocked: なし。
