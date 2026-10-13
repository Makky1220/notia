# Self-review report: ライブプレビュー（エディタ内インライン描画 + 設定トグル）

- Date: 2026-10-13
- Plan: `docs/plans/active/2026-10-13-live-preview.md`
- Reviewer: Big Pickle（opencode、メインコンテキスト。`reviewer` subagent が本 harness に存在しないため inline fallback）
- Scope: `feat/live-preview` の `main..HEAD`（15 files / +約1000 −3）
- Evidence: `docs/evidence/verify-2026-10-13-105715.log`（unit 271 passed / lint / typecheck）

## Evidence reviewed

- `git diff main...HEAD`（15 files）
- 主要: `src/renderer/src/lib/live-preview.ts`（新規 ViewPlugin + 純粋装飾ビルダー）、
  `src/renderer/src/lib/live-preview.test.ts`（14 tests）、`src/renderer/src/styles/live-preview.css`、
  `src/renderer/src/hooks/useCodeMirror.ts`（Compartment 配線）、
  `src/renderer/src/components/editor/{Editor,MarkdownEditor}/`、
  `src/renderer/src/components/settings/SettingsModal/`、`src/renderer/src/App.tsx`、
  `src/main/db/settings-model{,.test}.ts`、`src/preload/index.d.ts`
- `@codemirror/view` / `@codemirror/state` の実装を読み、`Decoration` の `startSide`
  （mark=5e8, replace=5e8−1）と `RangeSetBuilder` の順序制約（`from` 昇順、同位置は
  `startSide` 昇順）を確認。

## Findings

| Severity | Area            | Finding                                                                                                                                                         | Evidence                                                      | Recommendation                                                      |
| -------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| LOW      | maintainability | `updateSettings({ editor: { livePreview } })` は `editor` グループ全体を置換する。現状フィールドは1つで問題ないが、将来フィールドが増えると兄弟フィールドを消す | `App.tsx` 永続化 effect / `updateSettings` の浅いマージ       | tech-debt 化（下記 `2026-10-13-settings-group-shallow-replace.md`） |
| LOW      | maintainability | 既存 debt: `syncedSettingsRef` が常に `false` のため、`livePreview` も起動時に同一値の `settings:set` を1回送る（冪等）                                         | `docs/tech-debt/2026-10-12-settings-persist-always-writes.md` | 既存 entry に合流（新規 entry 不要）                                |
| LOW      | readability     | `decorateNode` の switch が約110行。ノード種別ごとの関数分割も可能だが、装飾ルールが1か所にまとまる利点もある                                                   | `live-preview.ts:199-309`                                     | 当面許容。複雑化したら分割                                          |
| LOW      | type-safety     | `TaskCheckboxWidget.eq(other: TaskCheckboxWidget)` はパラメータ型を狭める（メソッド bivariance で通る）。CM は任意の `WidgetType` を渡しうるが実行時は安全      | `live-preview.ts:81-87`                                       | 任意（`eq(other: WidgetType)` + 型ガードに変更してもよい）          |
| INFO     | test-flake      | `vault-service.test.ts > ignores .git writes` がフル並列実行時に稀にタイムアウト（12s）。本変更と無関係で、単体実行では 3/3 pass                                | `docs/evidence/verify-2026-10-13-105614.log`                  | tech-debt 化（下記 `2026-10-13-vault-service-fs-watcher-flaky.md`） |
| INFO     | security        | ウィジェット DOM は `createElement` / `textContent` / `setAttribute` のみで、外部入力の DOM 注入なし                                                            | `live-preview.ts`（BulletWidget / TaskCheckboxWidget）        | 対応不要                                                            |

CRITICAL / HIGH / MEDIUM の指摘なし。

## Positive notes

- 記法隠しは「カーソル・選択のある行」で抑制し、その行は生の記法を表示する（Obsidian 準拠）。
- 装飾順序の制約（`from` / `startSide`）を @codemirror 実装で確認し、`out.sort` を
  `startSide` でタイブレーク。`[**bold**](url)` や `~~**bold**~~` の入れ子重なりケースを
  テストで固定し、ビルダー例外を防止。
- 見出し・強調・リンクは既存 `markdownHighlighting` のタグ装飾を再利用し、タグのない
  打ち消し線・インラインコードのみ自前クラスを付与。重複スタイルを回避。
- トグルは `Compartment.reconfigure` で再マウントせず即時反映（cursor / undo を保持）。
- 設定は main（`EditorSettings`）/ preload（`SettingsEditor`）/ renderer の3層で型を同期し、
  `mergeEditorSettings` が非 boolean を `false` に強制（テスト付き）。
- タスクチェックボックスは per-element リスナー方式のため `ignoreEvent` を明示的に `true` とし、
  エディタ側のイベント処理を抑止（Storybook のクリック interaction test でトグルを検証）。

## Coverage gaps

- Electron 実機での目視確認（editor / split 両ペイン、ライトテーマ、日本語 IME 併用）は未実施。
  Storybook ブラウザテスト（unit 271 + storybook project 7、うち LivePreview 系 2）で DOM 挙動は確認。
- 巨大ドキュメントでの装飾再計算コストは未計測（`visibleRanges` 単位で計算するため影響は限定的な想定）。

## Tech debt identified

| Debt item                                                        | Impact                                                      | Why deferred                        | Trigger to pay down                         | Related plan/report                                           |
| ---------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------- | ------------------------------------------- | ------------------------------------------------------------- |
| 設定グループの浅い置換（`editor` / `appearance`）                | 将来グループにフィールドが増えると部分更新で兄弟を消す      | 現状各グループ1フィールドで実害なし | 該当グループに2つ目のフィールドを追加する時 | `docs/tech-debt/2026-10-13-settings-group-shallow-replace.md` |
| `vault-service.test.ts` の fs watcher テストが並列実行時に flaky | フルスイート実行時に稀に赤くなり、CI 失敗の誤検知になりうる | 本機能のスコープ外・既存挙動        | 次に vault watcher テストを触る時           | `docs/tech-debt/2026-10-13-vault-service-fs-watcher-flaky.md` |

## Recommendation

- Merge: 可（CRITICAL / HIGH / MEDIUM なし）
- Follow-ups: 上記 LOW 2件（グループ浅い置換 / `eq` 型）と INFO（flaky test）を必要時に解消。
