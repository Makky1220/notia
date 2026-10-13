# Markdown ノートアプリにライブプレビューを追加する

- Status: Draft
- Owner: opencode
- Date: 2026-10-13
- Related request: 「markdownノートアプリにおける書き方live previewの機能を追加したいです。また、live preview機能のon/offを切り替える設定も追加したいです。」
- Related issue: N/A
- Type: feat
- Branch: feat/live-preview

## Objective

CodeMirror 6 製のマークダウンエディタに、編集中その場でマークダウンを整形表示する
**ライブプレビュー**（Obsidian 風インライン描画）を追加する。あわせて、ライブプレビューを
有効/無効にする設定トグルを追加し、`settings` に永続化する。既定は無効（オプトイン）とし、
既存ユーザーの編集体験を変えない。

## Scope

1. **インライン描画エンジン**: CodeMirror の decoration / widget で、**カーソル・選択範囲が
   ない行**についてマークダウン記法を整形表示する。
   - 見出し（`#`〜`######`）: 先頭の `#` マーカーを隠し、行をサイズ・太さで装飾。
   - 強調（`**bold**` / `*italic*` / `~~strike~~`）: デリミタを隠し、テキストを装飾。
   - インラインコード（`` `code` ``）: バッククォートを隠し、コード用の背景・等幅フォント。
   - リンク（`[text](url)`）: デリミタを隠してリンクテキストを表示（`title` に URL）。
   - リスト（`-` / `1.`）・引用（`>`）: 行装飾で軽く整える。
   - タスク行（`- [ ]` / `- [x]`）: チェックボックス widget を描画し、クリックで
     `[ ]`/`[x]` をトグル（doc を直接編集）。
   - カーソル・選択がある行は生の記法を表示する（Obsidian と同じ挙動）。
2. **設定**: `settings.editor.livePreview`（boolean、既定 `false`）を追加。
   `SettingsModal` に「Editor」セクションとトグルを追加し、変更を永続化する。
3. **エディタ配線**: `App` → `MarkdownEditor` → `Editor` → `useCodeMirror` に `livePreview`
   を渡し、`Compartment` で実行時に extension を有効/無効化する（再マウントしない）。
4. **ドキュメント**: `README.md` にライブプレビューと設定トグルの説明を追記。

## Non-goals

- **画像・数式・Mermaid・テーブルのインライン描画**。現状 vault 相対パスを解決する
  アセット配信機構が存在しないため、これらはライブプレビューでは記法のまま（装飾のみ）
  残し、従来どおり split 右ペインの `Preview` に描画を委ねる（下記 Assumptions 参照）。
- リンククリックでの外部ブラウザ起動（`shell.openExternal` の新規 IPC は追加しない）。
- 第 4 の ViewMode（`live`）追加、ツールバーへのトグル追加、キーマップアクション追加。
- コマンドパレット / 既存 `Preview`（unified + rehype）パイプラインの置き換え。
- `settings` の他項目・テーマ・IPC 契約の変更。

## Assumptions

- ライブプレビューは **エディタペイン**（`viewMode === 'editor'` または `'split'` の左側）に
  適用する描画オプションであり、ViewMode を増やさない（ユーザー選択）。
- 既定値は `false`（オプトイン）。マージ時に欠損・非 boolean は `false` に寄せる（ユーザー選択）。
- 画像・数式・Mermaid は現状 `Preview.tsx` でも実質描画できていない（相対パス解決・専用
  プロトコルなし）。したがってライブプレビューのスコープから外す。将来アセット機構を
  入れる際に widget を追加できる構造にする。
- 表示崩れを避けるため、装飾は可視ビューポート範囲のみを対象にし、巨大ドキュメントでの
  再計算コストを抑える。
- 設定の永続化は `window.api.updateSettings({ editor: { livePreview } })` の 1 経路。
  `updateSettings` は partial を shallow merge するため `editor` オブジェクト全体を渡す。

## Affected areas

| File                                                                           | 変更内容                                                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `src/main/db/settings-model.ts`                                                | `EditorSettings` 型・`editor` フィールド・既定値・merge 関数        |
| `src/main/db/settings-model.test.ts`                                           | `editor.livePreview` の既定値 / 真偽値のみ受理のテスト              |
| `src/preload/index.d.ts`                                                       | `SettingsEditor` 型と `AppSettings.editor` の型追加                 |
| `src/renderer/src/lib/live-preview.ts` (新規)                                  | decoration ビルダ + ViewPlugin + checkbox widget + Compartment 拡張 |
| `src/renderer/src/lib/live-preview.test.ts` (新規)                             | 純粋関数（装飾計算）のユニットテスト                                |
| `src/renderer/src/styles/live-preview.css` (新規)                              | ライブプレビュー用クラス（見出し・強調・コード・リンク・リスト）    |
| `src/renderer/src/hooks/useCodeMirror.ts`                                      | `livePreview` compartment を追加し、prop 変化で reconfigure         |
| `src/renderer/src/components/editor/Editor/Editor.tsx`                         | `livePreview` prop を hook へ受け渡し                               |
| `src/renderer/src/components/editor/MarkdownEditor/MarkdownEditor.tsx`         | `livePreview` prop を `Editor` へ受け渡し                           |
| `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`         | Editor セクション + トグル UI + props                               |
| `src/renderer/src/App.tsx`                                                     | `livePreview` state・bootstrap 読込・永続化 effect・props 配線      |
| `src/renderer/src/components/settings/SettingsModal/SettingsModal.stories.tsx` | 新 props の追加、トグル story                                       |
| `src/renderer/src/components/editor/Editor/Editor.stories.tsx`                 | ライブプレビュー有効時の story + interaction test                   |
| `README.md`                                                                    | ライブプレビュー / 設定トグルの記述                                 |

## Design decisions

- **描画の作り込み**: Obsidian 風インライン描画（記法を隠し、その場で整形・widget 描画）。
  ユーザー選択。差分と検証コストは最大だが要望に最も合致する。
- **適用範囲**: エディタ設定として editor/split のエディタペインにのみ適用。ViewMode は
  増やさない。ユーザー選択。
- **既定値**: OFF（オプトイン）。ユーザー選択。後方互換を優先。
- **設定スキーマ**: 既存 `appearance` / `fontSettings` に倣い、新規 `editor` グループ
  `{ livePreview: boolean }` を追加する。トップレベル散在を避け、将来のエディタ設定
  （例: 行番号表示）を足せるようにする。妥当な既定として採用。
- **動的切替**: `Compartment` で extension を reconfigure し、トグル時にエディタを
  再マウントしない（カーソル・undo 履歴を保持）。`useCodeMirror` は初期化済み view を
  保持しているため compartment が最も摩擦が少ない。
- **スコープ限定**: 画像・数式・Mermaid・テーブルはインライン描画しない（Assumptions 参照）。
  必要なら実装中にユーザーへ再確認する。
- Critical forks: 上記で主要分岐は解決済み（描画深度・適用範囲・既定値・スキーマ・動的切替）。

## Acceptance criteria

- [ ] `settings.editor.livePreview` が既定 `false` で、欠損・非 boolean は `false` にマージされる。
- [ ] ライブプレビュー ON で、カーソル行以外の見出し/強調/インラインコード/リンク/リスト/
      引用が整形表示され、記法マーカーが非表示になる。
- [ ] カーソル行では生のマークダウン記法が表示される（Obsidian 挙動）。
- [ ] タスク行のチェックボックスをクリックすると doc の `[ ]`/`[x]` がトグルし、自動保存に乗る。
- [ ] Settings モーダルの Editor セクションでトグルでき、変更が `settings.editor.livePreview`
      に永続化され、再起動後も維持される。
- [ ] トグル切替時にエディタが再マウントされず、カーソル位置と undo 履歴が保持される。
- [ ] ライブプレビュー OFF で従来の CodeMirror 表示が完全に維持される（回帰なし）。
- [ ] split/preview の既存 `Preview` 描画に変化がない。
- [ ] `pnpm run lint` / `typecheck` / `format:check` / `test` が通る。
- [ ] `./scripts/run-verify.sh` が exit 0。

## Implementation outline

1. **設定モデル**: `settings-model.ts` に `EditorSettings` と merge を追加、preload 型を更新、
   `settings-model.test.ts` を追加 → commit。
2. **設定 UI + 配線**: `SettingsModal` に Editor トグル、`App` に state/永続化/props 配線 →
   commit。
3. **ライブプレビュー本体**: `live-preview.ts`（decoration ビルダ・widget・compartment 拡張）と
   `live-preview.css`、`useCodeMirror` / `Editor` / `MarkdownEditor` 配線 → commit。
4. **テストと story**: `live-preview.test.ts`、`Editor.stories.tsx` の有効時 story + interaction
   test、`SettingsModal.stories.tsx` 更新 → commit。
5. **README 更新** → commit。
6. verify / self-review / test。

## Verify plan

- Static analysis checks: `./scripts/run-verify.sh`（lint + typecheck）、`pnpm run format:check`。
- Spec compliance criteria to confirm: 各受け入れ基準をコード + 手動確認。特に「カーソル行は
  生表示」「OFF で完全に従来挙動」「トグルで再マウントしない」。
- Documentation drift to check: `README.md` の機能/設定一覧、`src/preload/index.d.ts` と
  `settings-model.ts` の型一致、`docs/architecture` にエディタ記述があれば追随。
- Evidence to capture: verify ログ、`pnpm run test` ログ、Storybook interaction test 結果、
  スクリーンショット（ON/OFF のエディタ表示）。

## Test plan

- Unit tests: `settings-model.test.ts`（既定値 / 真偽値以外の除外 / 他設定を壊さない）。
  `live-preview.test.ts` — headless な `EditorState`（`markdown()` 拡張 + doc）を生成し、
  装飾ビルダの出力（置換レンジ・行装飾クラス・widget 挿入位置）を検証。純粋関数として
  エクスポートし、`EditorView` なしでテスト可能にする。
- Integration tests: Storybook（browser project）で `Editor` を livePreview 有効にして描画し、
  記法が隠れること / カーソル行は生表示 / チェックボックストグルで `onChange` が呼ばれること
  を interaction test で確認。
- Regression tests: livePreview OFF 時の `Editor` 既存 story（`EmojiCompletion` /
  `TransparentGutter` 等）が通ること。既存 `pnpm run test`（unit）が通ること。
- Edge cases: 空ドキュメント / ネストした強調 / 見出し直後の改行 / 選択範囲あり / 巨大
  ドキュメント（可視範囲のみ装飾）/ コードフェンス内は装飾しない / チェックボックス行で
  カーソルがある場合。
- Evidence to capture: test ログ、Storybook interaction test 結果。

## Risks and mitigations

- **リスク**: decoration がドキュメント全体を走査し、大きなノートで入力が重くなる →
  `EditorView.visibleRanges` に限定して構築し、ドキュメント全体走査を避ける。
- **リスク**: マーカー非表示（`Decoration.replace`）が選択・コピー・IME と干渉する →
  置換範囲は記法マーカーのみに限定し、カーソル・選択行は生表示にして干渉を避ける。
  IME 変換中の再計算で崩れないことを手動確認。
- **リスク**: チェックボックス widget のトグルで自動保存ループや二重トグルが起きる →
  `editorView.dispatch` の `changes` 経由で 1 回だけ編集し、既存 `onChange` → 自動保存に委ねる。
- **リスク**: `Compartment` の reconfigure 漏れでトグルが即時反映されない → `livePreview`
  prop の `useEffect` で `view.dispatch({ effects: compartment.reconfigure(...) })`。
- **リスク**: 設定永続化の shallow merge で `editor` の他フィールドを消す → 現時点で
  `editor` は `livePreview` のみ。追加時は merge 方針を見直す。
- **リスク**: 記法装飾が他テーマでコントラスト不足 → 色は既存 `--app-syntax-*` /
  `--app-*` トークンを参照し、テーマ非依存にする。

## Rollout or rollback notes

- スライス単位で独立コミットし、問題時はスライス単位で revert 可能。
- 設定は新規キーの追加のみで後方互換（欠損は既定 `false`）。破壊的変更・データ移行なし。
- 機能が不安定な場合はトグルの既定 OFF を維持したままマージ可能。

## Deviations

- **見出しの描画**: 当初は heading のフォントサイズを CSS クラスで付ける想定だったが、
  既存 `editorHighlightStyle` が `markdownHighlighting` の `tags.heading1..6` を既に
  サイズ・太字で装飾しているため、ライブプレビューでは `HeaderMark` を隠すだけにした
  （重複スタイルを避ける）。同様に強調・リンクは既存タグで装飾済みのためマーカーを隠すのみ。
- **打ち消し線・インラインコード**: `markdownHighlighting` に該当タグがなく既存スタイルも
  ないため、内容に `cm-live-strike` / `cm-live-inline-code` を付与。
- **リンク**: 当初案は「デリミタを隠し、`title` に URL を付ける」だったが、リンクテキストは
  既存 `tags.link` で着色済みのため、表示は記法（`[`, `]`, `(`, `)`, URL, タイトル）を
  隠すのみとした。`title`（ホバーで URL 表示）は追加していない。リンククリックでの外部起動は
  非ゴールのため、クリック可能性は持たせない。
- **リスト / 引用**: 案では「行装飾で軽く整える」だったが、実装は記法マーカーの隠蔽/置換に
  留めた。箇条書きの `-`/`*`/`+` は `•` widget に置換し、番号付きリストは番号を保持。
  引用の `>` は隠すのみ（行装飾は未使用）。
- **スライス実装の委譲**: この harness に `implementer` subagent が存在しないため、
  skill の dispatch-failure fallback に従い全スライスを inline 実装（post-implementation
  pipeline は別途 inline で実施）。

## Open questions

- 画像・数式・Mermaid のインライン描画を将来スコープに含めるか（現状は非ゴール）。実装中に
  ユーザーへ再確認する。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
