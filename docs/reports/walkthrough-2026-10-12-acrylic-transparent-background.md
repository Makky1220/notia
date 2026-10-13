# Walkthrough: 透過背景（macOS vibrancy / Windows acrylic）

## What changed

設定 → Appearance の「Transparent background」トグルで、ウィンドウ全体を
macOS の vibrancy / Windows の acrylic（すりガラス）にする機能を追加した。
主な変更は 3 層:

1. **main 層** — 保存済み設定を読み、プラットフォームに応じた背景材質を
   `BrowserWindow` へ適用する。実行時トグルにも対応。
2. **renderer 層** — `<html data-transparent="true">` を軸に、テーマの面トークンを
   `color-mix(...)` で半透明化する CSS を注入する。
3. **UI 層** — `SettingsModal` にトグルを追加し、`AppSettings.appearance` に永続化。

## Key files to read first

| 順序 | ファイル                                                               | 役割                                                          |
| ---- | ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1    | `src/main/window-backdrop.ts`                                          | プラットフォーム → 背景材質の純ロジック（electron 非依存）    |
| 2    | `src/main/index.ts`                                                    | `createWindow()` で構築時に適用、`settings:set` で実行時適用  |
| 3    | `src/renderer/src/plugins/runtime.ts`                                  | `themeToTranslucentCss` / `applyTransparentBackground`        |
| 4    | `src/renderer/src/App.tsx`                                             | 透過 state・bootstrap・永続化 effect・`data-transparent` 反映 |
| 5    | `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx` | Appearance トグル UI                                          |
| 6    | `src/main/db/settings-model.ts`                                        | `AppearanceSettings` と既定値・マージ                         |

## Main control flow

**起動時**

1. `createWindow()` が `repo.getStoredSettings(db).appearance.transparentBackground`
   を読む。
2. `backdropForPlatform(process.platform, enabled)` で材質を決定。
3. 有効時は `backgroundColor` を渡さず、`vibrancy` + `visualEffectState`（macOS）
   または `backgroundMaterial: 'acrylic'`（Windows）を付ける。無効時のみ
   `backgroundColor: '#1e1e1e'`（白フラッシュ防止）。
4. レンダラーは bootstrap で設定を読み、`applyTransparentBackground(true)` が
   `<html data-transparent="true">` を付与。注入済み CSS が半透明トークンを効かせる。

**実行時トグル**

1. `SettingsModal` のチェックボックス → `App.tsx` の state 更新 → 永続化 effect が
   `window.api.updateSettings({ appearance: { transparentBackground } })`。
2. main の `settings:set` が `partial` に `appearance` を含む場合、
   `BrowserWindow.getAllWindows()` に `applyWindowBackdrop()` を適用。
3. `applyWindowBackdrop()` は `setVibrancy` / `setBackgroundMaterial` に加えて
   `setBackgroundColor(TRANSPARENT | FALLBACK)` を呼び、WebContents 背景も揃える。

## Risky code paths

- **`backgroundColor` と材質の相互作用** — Electron は `backgroundColor` オプション
  があると WebContents 背景をその不透明色で塗る。有効時に渡すと材質が隠れるため、
  有効時は渡さない（`electron_api_browser_window.cc` で確認）。無効時の白フラッシュは
  `FALLBACK_BACKGROUND` で回避。
- **実行時トグル** — 構築時 option は変更できないため、`setBackgroundColor` を
  明示的に呼んでウィンドウ背景と WebContents 背景を揃える。Windows の
  `setBackgroundMaterial('none')` は白背景を設定するので、その後に上書きする。
- **CSS の二重合成** — 透過トークンはテーマ定義のリテラルを `color-mix` に包む。
  `var()` の自己参照を避けつつ全テーマへ自動適用できる。ただし同一トークンが
  親子で重なると不透明度が上がる（例: 行番号ガター）。
- **`syncedSettingsRef`** — 常に `false` のレガシーフラグのため、起動時に
  同一値の `settings:set` が 1 回走る（tech-debt に記録済み）。

## What a human reviewer should pay special attention to

- `src/main/index.ts` の `BrowserWindow` オプション組み立て（有効/無効で
  `backgroundColor` の有無が切り替わる点）。
- `src/main/window-backdrop.ts` のプラットフォーム分岐と no-op フォールバック。
- `src/renderer/src/plugins/runtime.ts` のトークン分類（chrome 55% / surface 72%、
  light は 68% / 80%）と、文字・ボーダーを半透明化しない方針。
- `src/renderer/src/components/editor/editor-theme.ts` の `.cm-gutters` を
  `transparent` にした変更（二重合成の解消、回帰テストは `Editor.stories.tsx`）。

## Known limitations

- Windows の acrylic は本環境（macOS）で実機検証できていない（純ロジックの
  単体テストと no-op フォールバックのみ）。
- Windows は 11 22H2+ 前提。それ以前では材質が付かず、背景は透明（無ぼかし）に
  なる（README / プランに記載）。
- 実行時に有効化した場合、macOS の `visualEffectState: 'active'` は設定できない
  （起動時のみ適用）。非フォーカス時の見え方が起動時とわずかに異なりうる。
- ネイティブ材質の見た目自体はユニットテストで検証できない（Storybook と
  DOM 契約で担保）。
