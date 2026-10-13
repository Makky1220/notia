# Walkthrough: エディタ内ライブプレビュー（Obsidian 風インライン描画 + 設定トグル）

## What changed

CodeMirror 6 製マークダウンエディタに、**カーソル・選択のない行**でマークダウンを
その場で整形表示するライブプレビューを追加した。あわせて Settings → Editor に
ON/OFF トグルを追加し、`settings.editor.livePreview`（既定 `false`）に永続化する。
変更は 3 層:

1. **main 層** — `AppSettings.editor.livePreview` を追加（既定 `false`、`mergeEditorSettings`
   で非 boolean を `false` に強制）。
2. **renderer 層** — `live-preview.ts` の装飾エンジン（ViewPlugin + 純粋ビルダー）と
   `live-preview.css`。`useCodeMirror` に `Compartment` を配線し、再マウントなしで即時反映。
3. **UI 層** — `SettingsModal` に Editor セクションとトグルを追加し、`App.tsx` で
   bootstrap 読み込み・永続化。

## Key files to read first

| 順序 | ファイル                                                               | 役割                                                                           |
| ---- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1    | `src/renderer/src/lib/live-preview.ts`                                 | 装飾ビルダー（純粋関数）・ViewPlugin・Bullet/タスク checkbox widget            |
| 2    | `src/renderer/src/lib/live-preview.test.ts`                            | ビルダーの単体テスト（14 件、記法種別ごと + 入れ子 + アクティブ行 + 例外防止） |
| 3    | `src/renderer/src/hooks/useCodeMirror.ts`                              | `livePreviewCompartment` の初期化と `Compartment.reconfigure` による動的切替   |
| 4    | `src/renderer/src/styles/live-preview.css`                             | 打ち消し線・インラインコード・`•`・チェックボックスの自前スタイル              |
| 5    | `src/main/db/settings-model.ts`                                        | `EditorSettings`・既定値・`mergeEditorSettings`                                |
| 6    | `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx` | Editor セクションのトグル UI                                                   |
| 7    | `src/renderer/src/App.tsx`                                             | `livePreview` state・bootstrap・永続化 effect                                  |
| 8    | `src/renderer/src/components/editor/Editor/Editor.stories.tsx`         | `LivePreview` / `LivePreviewTaskCheckbox` のブラウザ interaction テスト        |

## Main control flow

**起動時**

1. `App.tsx` が bootstrap で `window.api.getSettings()` を読み、`loaded.editor.livePreview`
   を `livePreview` state に反映。
2. `Editor` へ `livePreview` を渡し、`useCodeMirror` の生成 effect が
   `livePreviewCompartment.of(props.livePreview ? livePreviewExtension : [])` を拡張に含める。
3. `EditorView` は `Editor` コンポーネントの `key`（`${activeTab.id}:${syncVersion}`）で
   のみ再作成される（トグルでは再作成されない）。

**装飾の再計算**

1. `LivePreviewPlugin.update` は `docChanged || selectionSet || viewportChanged` の
   たびに `buildLivePreviewDecorations(state, visibleRanges)` を呼ぶ。
2. ビルダーは `syntaxTree(state).iterate` で可視範囲のみ走査し、`HeaderMark` /
   `EmphasisMark` / `StrikethroughMark` / `CodeMark`（`InlineCode` 配下のみ）/
   `LinkMark` / `URL` / `LinkTitle` / `ListMark` / `QuoteMark` / `TaskMarker` を分類。
3. カーソル・選択のある行（`collectActiveLines`）の記法は隠さず生表示。
4. 装飾は `from` 昇順、同位置は `Decoration.startSide` 昇順（replace=5e8−1 < mark=5e8）
   でソートしてから `RangeSetBuilder` に渡す（入れ子の重なりで例外にしない）。

**実行時トグル**

1. `SettingsModal` のチェックボックス → `App.tsx` の state 更新 → 永続化 effect が
   `window.api.updateSettings({ editor: { livePreview } })`。
2. `useCodeMirror` の `[view, props.livePreview]` effect が
   `view.dispatch({ effects: livePreviewCompartment.reconfigure(...) })`。
   カーソル・undo 履歴・スクロールは保持される。

**タスクのチェックボックス**

1. `TaskMarker` を `TaskCheckboxWidget` に置換。`mousedown` を `preventDefault` して
   フォーカス移動（=行のアクティブ化）を防ぐ。
2. `click` で `view.dispatch({ changes: { from, to, insert: checked ? '[ ]' : '[x]' } })`。
   `ignoreEvent` は `true` を返し、エディタ側のイベント処理を抑止する。

## Risky code paths

- **`RangeSetBuilder` の順序制約** — `from` 昇順 + 同位置は `startSide` 昇順が必要。
  入れ子（例 `[**bold**](url)`, `~~**x**~~`）で mark と replace が同じ `from` に
  並ぶため、`(from, startSide)` でタイブレークしている。崩れると
  「Ranges must be added sorted」で例外になる。ユニットテストで例外しないことを固定。
- **`CodeMark` の共有** — `CodeMark` はインラインコードとフェンスコードで共有される。
  `CodeMark` の親が `InlineCode` の場合のみ隠す（フェンスコードは装飾対象外）。
- **アクティブ行の判定** — `doc.lineAt(pos)` は `0..doc.length` を許容する
  （`pos < 0 || pos > length` のみ throw）。選択が末尾・先頭でもクラッシュしない。
- **トグルと再マウント** — 生成 effect は `if (!view && container)` ガード。
  `props.livePreview` を依存に含めても `view` 確定後は no-op で、再マウントしない。
- **`syncedSettingsRef`** — 常に `false` の既存フラグのため、起動時に同一値の
  `settings:set` が 1 回走る（`docs/tech-debt/2026-10-12-settings-persist-always-writes.md`）。

## What a human reviewer should pay special attention to

- `buildLivePreviewDecorations` のソートキーと、`Strikethrough` / `InlineCode` の
  内容 mark が「マーカー間の隙間」のみを覆う点（重なり回避の設計）。
- 記法隠しの条件 `isRangeActive`（複数選択範囲、複数行選択の扱い）。
- タスクチェックボックスの `ignoreEvent: true` と `mousedown` preventDefault の
  組み合わせ（クリックでカーソルが動かず、行がアクティブ化しないこと）。
- `SettingsModal` Editor セクションの props 配線と `App.tsx` の永続化 effect。

## Known limitations

- 画像・数式（KaTeX）・Mermaid・テーブルのインライン描画は対象外（アセット配信機構が
  ないため）。リンクの `title`（ホバーで URL 表示）も未実装。リンククリックでの
  外部起動は非ゴール。
- Electron 実機での目視（ライトテーマ、split 両ペイン、日本語 IME、巨大ノートの
  入力応答）は未実施。Storybook ブラウザテストで DOM 挙動のみ確認。
- `format:check` は本ブランチ外の既存 5 ファイル（2026-10-04 slash-command 系）の
  未整形のみで失敗する（本 diff のファイルは整形済み）。
