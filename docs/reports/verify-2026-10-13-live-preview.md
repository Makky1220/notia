# Verify report: ライブプレビュー（エディタ内インライン描画 + 設定トグル）

- Date: 2026-10-13
- Plan: `docs/plans/active/2026-10-13-live-preview.md`
- Verifier: Big Pickle（opencode、メインコンテキスト。`verifier` subagent が本 harness に存在しないため inline fallback）
- Scope: `feat/live-preview` の `main..HEAD`（15 files / +約1000 −3）
- Evidence: `docs/evidence/verify-2026-10-13-live-preview.log`、
  `docs/evidence/verify-2026-10-13-110101.log`（static）、`docs/evidence/verify-2026-10-13-105715.log`（full）

## Spec compliance

| Acceptance criterion                                                                                        | Status                 | Evidence                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings.editor.livePreview` が既定 `false`、欠損・非 boolean は `false` にマージ                          | Verified               | `settings-model.ts` `DEFAULT_SETTINGS.editor` / `mergeEditorSettings`。`settings-model.test.ts` の `mergeSettings editor`（既定/true/非boolean/他設定不変）が pass                                 |
| カーソル行以外の見出し/強調/インラインコード/リンク/リスト/引用が整形され、記法が隠れる                     | Verified               | `live-preview.ts` の `buildLivePreviewDecorations`。`live-preview.test.ts` 14 tests（見出し・強調・打ち消し・インラインコード・リンク・bullet・タスク）が pass                                     |
| カーソル行では生のマークダウン記法が表示される                                                              | Verified               | `isRangeActive` / `collectActiveLines`。`live-preview.test.ts` "reveals raw syntax on the active line" が pass                                                                                     |
| タスク行チェックボックスのクリックで doc の `[ ]`/`[x]` がトグルし、自動保存に乗る                          | Verified               | Storybook `LivePreviewTaskCheckbox` がクリック後に `onChange` を `[x]` 付きで呼ぶことを検証（browser 7 tests pass）。`onChange` → `App` の既存自動保存に接続                                       |
| Settings モーダルの Editor セクションでトグルでき、`settings.editor.livePreview` に永続化され再起動後も維持 | Verified               | `SettingsModal.tsx` Editor セクション + props、`App.tsx` bootstrap `setLivePreview(loaded.editor.livePreview)` + 永続化 effect。`SettingsModal.stories.tsx` `LivePreviewEnabled` が checked を検証 |
| トグル切替時にエディタが再マウントされず、カーソル位置と undo 履歴が保持される                              | Partially verified     | `useCodeMirror.ts` の `Compartment.reconfigure`（`Editor` の `key` は不変）。コード上は再マウントなし。カーソル/undo の自動アサーションは未実施                                                    |
| ライブプレビュー OFF で従来の CodeMirror 表示が完全に維持される（回帰なし）                                 | Verified               | `livePreview` 既定 `false`。既存 Editor story（`EmojiCompletion` / `TransparentGutter` 等）+ unit 271 が pass                                                                                      |
| split/preview の既存 `Preview` 描画に変化がない                                                             | Verified               | `git diff main...HEAD` に `Preview.tsx` / rehype パイプラインの変更なし                                                                                                                            |
| `pnpm run lint` / `typecheck` / `test` が通る                                                               | Verified               | `run-static-verify.sh` exit 0（lint/typecheck）、full verify で unit 271 pass                                                                                                                      |
| `pnpm run format:check` が通る                                                                              | Not met (pre-existing) | 本ブランチのファイルは整形済み。失敗は 2026-10-04 slash-command 系の既存 5 ファイルのみ（本 diff 非対象）                                                                                          |
| `./scripts/run-verify.sh` が exit 0                                                                         | Verified               | `docs/evidence/verify-2026-10-13-105715.log`（All verifiers passed）                                                                                                                               |

## Static analysis

| Command                                                              | Result | Notes                                                                                                            |
| -------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh`                                     | pass   | lint（既存 warning のみ、`exhaustive-deps` の新規 warning は修正済み）+ typecheck（node/web 両方）               |
| `pnpm exec vitest run --project storybook`（Editor + SettingsModal） | pass   | 15 tests（`LivePreview` / `LivePreviewTaskCheckbox` / `LivePreviewEnabled` を含む）                              |
| `pnpm run format:check`                                              | fail   | 既存 5 ファイル（`docs/plans/archive/2026-10-04-slash-command.md` ほか）の未整形のみ。本 diff のファイルは対象外 |

## Documentation drift

| Doc / contract                                 | In sync? | Notes                                                                                             |
| ---------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `README.md`                                    | Yes      | Editor（ライブプレビュー）節と設定保存キー一覧の `editor.livePreview` を追記                      |
| `src/preload/index.d.ts` ↔ `settings-model.ts` | Yes      | `SettingsEditor` / `EditorSettings` の形が一致（既存の `Settings*` ↔ `*Settings` 命名慣習に追随） |
| `docs/plans/active/2026-10-13-live-preview.md` | Yes      | Deviations にリンク `title` 非対応・リスト/引用の扱い・見出しのタグ再利用を追記済み               |
| `docs/tech-debt/`                              | Yes      | グループ浅置換・flaky test の 2 件を追加                                                          |
| `keymap-catalog` / IPC 契約                    | Yes      | キーマップ・IPC チャネルの変更なし（`KEYMAP_ACTIONS` 17 のまま）                                  |

## Observational checks

- Storybook ブラウザテストで、ライブプレビュー ON 時に `#`・バッククォート・`**` 等のマーカーが DOM 上
  非表示になり、`cm-live-inline-code` / `cm-live-task-checkbox` が描画されることを確認。
- チェックボックスクリックで `[ ]` → `[x]` の doc 変更が `onChange` に届くことを確認（自動保存経路）。
- コードフェンス内は装飾対象外（`live-preview.test.ts` "does not decorate fenced code blocks"）。

## Coverage gaps

- Electron 実機での目視（ライトテーマ、split 両ペイン、日本語 IME 変換中の挙動、巨大ノートの入力応答）は未実施。
- トグル切替時のカーソル位置・undo 履歴保持は自動テスト未実施（コード上は `Compartment` 再構成のみで `key` 不変）。
- split 右ペイン `Preview` の見た目回帰は未目視（diff 上ノータッチ）。
- `format:check` は既存 drift で赤（本変更に起因せず）。

## Verdict

- Verified: 設定モデル/マージ、記法隠しと整形、カーソル行の生表示、タスクチェックボックスのトグル、
  設定 UI と永続化経路、OFF 時の回帰なし、Preview 非変更、lint/typecheck/test、`run-verify.sh` exit 0。
- Partially verified: トグル時のカーソル/undo 保持（コード上は担保、自動テストなし）。
- Not verified: 実機目視（ライトテーマ/IME/巨大ノート）、`format:check`（既存 drift のみで失敗）。
