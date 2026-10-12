# アクリル/すりガラス風の透過背景（macOS vibrancy / Windows acrylic）を設定で切り替え可能にする

- Status: Complete
- Owner: opencode
- Date: 2026-10-12
- Related request: 「アクリル透過の背景を有効にする機能を追加したい。」
- Related issue: N/A
- Type: feat
- Branch: feat/acrylic-transparent

## Objective

設定に「Transparent background」トグルを追加し、有効時にウィンドウ全体を
macOS の vibrancy / Windows の acrylic（すりガラス）で半透明にする。ダーク /
ライト両テーマで可読性を保ちつつ、背景のぼかしを活かす。設定は永続化され、
実行時トグルで即時反映される（再起動不要）。

## Scope

1. **設定モデル**: `AppSettings` に `appearance.transparentBackground: boolean`
   （既定 `false`）を追加し、`mergeSettings` でブール強制する。
2. **main 層**: プラットフォーム → 背景材質の純ロジック（`window-backdrop.ts`）
   を追加。`createWindow()` の `BrowserWindow` オプションと `settings:set`
   ハンドラから適用する。
3. **preload**: `window.api.platform` を公開し、`AppSettings` に `appearance`
   を追加する。
4. **renderer**: テーマ CSS 注入時に、`[data-theme][data-transparent='true']`
   で効く半透明の面トークンを併せて生成する。`App.tsx` に透過 state・bootstrap・
   永続化 effect・`<html data-transparent>` 反映を追加。
5. **UI**: `SettingsModal` に Appearance セクションのトグルを追加
   （対応プラットフォームのみ操作可）。Story を追加。README を更新。

## Non-goals

- Linux 対応（背景材質 API がないため no-op・トグルは無効表示）。
- テーマ定義そのものの変更（同梱テーマの色は一切変更しない）。
- `transparent: true` の使用（リサイズ・影・最大化の制約を避けるため）。
  材質のみを使い、Electron の自動透過に乗る。
- 透過の強さ（alpha）をユーザーが微調整する UI。

## Assumptions

- macOS は `vibrancy: 'under-window'` + `visualEffectState: 'active'`、
  Windows は `backgroundMaterial: 'acrylic'`（Windows 11 22H2+）を使う。
- Electron は材質付きウィンドウの WebContents 背景を自動で透明化するが、
  それは `backgroundColor` オプションを渡さない場合に限られる
  （`electron_api_browser_window.cc`）。したがって透過オン時は
  `backgroundColor` を渡さない。
- 実行時の材質変更では構築時 option を変えられないため、`setVibrancy` /
  `setBackgroundMaterial` に加えて `setBackgroundColor` で背景を揃える。
- 半透明化はテーマ定義のリテラル値を `color-mix(in srgb, <値> <alpha>, transparent)`
  に包んで実現する（`var()` の自己参照サイクルを避ける）。

## Affected areas

| File                                                                   | 変更内容                                                         |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `src/main/db/settings-model.ts`                                        | `AppearanceSettings` / 既定値 / `mergeAppearanceSettings`        |
| `src/main/db/settings-model.test.ts`                                   | appearance のマージ / ブール強制テスト                           |
| `src/main/window-backdrop.ts`                                          | プラットフォーム → 材質の純ロジック（新規）                      |
| `src/main/window-backdrop.test.ts`                                     | 上記のテスト（新規）                                             |
| `src/main/index.ts`                                                    | 構築時の材質 + 条件付き `backgroundColor`、`settings:set` で適用 |
| `src/preload/index.ts`                                                 | `api.platform` 公開                                              |
| `src/preload/index.d.ts`                                               | `AppSettings.appearance` / `api.platform` 型                     |
| `src/renderer/src/plugins/runtime.ts`                                  | 半透明トークン生成 + `applyTransparentBackground`                |
| `src/renderer/src/plugins/runtime.test.ts`                             | 半透明 CSS 生成テスト（新規）                                    |
| `src/renderer/src/App.tsx`                                             | 透過 state・bootstrap・永続化 effect・`data-transparent` 反映    |
| `src/renderer/src/components/editor/editor-theme.ts`                   | 行番号ガターを透明化（二重合成の解消）                           |
| `src/renderer/src/components/editor/Editor/Editor.stories.tsx`         | ガター透明の回帰ストーリー                                       |
| `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx` | Appearance セクションのトグル                                    |
| `.../SettingsModal.stories.tsx`                                        | 透過ストーリー追加                                               |
| `README.md`                                                            | UI / Theme 節に透過背景の説明を追記                              |

## Design decisions

- **対象プラットフォーム**: macOS（vibrancy）/ Windows（acrylic）のみ。
  Linux は非対応でトグルを無効表示。ユーザー選択。
- **スコープ**: ウィンドウ・サイドバー・ヘッダー・モーダル・エディタ・
  プレビューまで全体を半透明化。ユーザー選択。
- **テーマ**: ダーク / ライト両対応。ユーザー選択。
- **トグル表示名**: 「Transparent background」。
- **alpha**: 可読性重視の段階的値。ダークはクローム 55% / 面 72%、ライトは
  より高め（68% / 80%）。文字色・ボーダーは不透明のまま。
- **実装方式**: `transparent: true` は使わず材質 API + WebContents 自動透過に乗る。
- **エディタのガター**: CodeMirror の行番号ガター（`.cm-gutters`）は自前の背景を
  持たせず `transparent` にする。背景を持たせると `.cm-editor` の背景（同じ
  `--app-editor-bg`）と二重合成され、透過時に行番号の帯だけ不透明に見える。
  不透明時は下の `.cm-editor` が同色なので見た目は変わらない。
- Critical forks: None（ユーザー確認済み）。

## Acceptance criteria

- [x] 設定 → Appearance に「Transparent background」トグルが表示される。
- [x] macOS では操作可能、Linux では無効表示（「Not supported on this platform.」）。
- [x] 有効時、macOS は vibrancy（`under-window`）、Windows は acrylic が適用される。
- [x] 実行時トグル（再起動なし）で材質とウィンドウ背景が切り替わる。
- [x] 主要な面（window / sidebar / surface / editor / preview）が半透明化し、
      文字・ボーダーは不透明のまま。
- [x] ダーク / ライト両テーマで可読性を保つ。
- [x] `appearance.transparentBackground` が永続化され、再起動後も維持される。
- [x] `pnpm run lint` / `typecheck` / `build` が通る。
- [x] Storybook ストーリーが壊れない。

## Implementation outline

1. 設定モデル（`settings-model.ts`）＋テスト。
2. main 純ロジック（`window-backdrop.ts`）＋テスト、`index.ts` 配線。
3. preload（`platform` / 型）。
4. renderer（`runtime.ts` 半透明 CSS、`App.tsx` 配線）。
5. UI（`SettingsModal` + Story）、README。
6. verify / self-review / test。

## Verify plan

- Static analysis checks: `./scripts/run-verify.sh`（lint + typecheck）、
  `pnpm run build`。
- Spec compliance criteria to confirm: 上記受け入れ基準をコードで確認。
- Documentation drift to check: `README.md` の UI / Theme 記述。
- Evidence to capture: verify ログ、build 成否、Storybook テスト成否。

## Test plan

- Unit tests: `settings-model.test.ts`（appearance マージ / ブール強制）、
  `window-backdrop.test.ts`（プラットフォーム別マッピングと適用）、
  `runtime.test.ts`（半透明 CSS 生成）。
- Integration tests: なし（UI / native 材質）。Storybook テストで UI を確認。
- Regression tests: 既存の settings-model / keymap テストが壊れないこと。
- Edge cases: 非対応プラットフォーム、材質トークン欠落テーマ、不正な
  ブール値（文字列・数値）の強制変換。
- Evidence to capture: test ログ。

## Risks and mitigations

- **リスク**: `backgroundColor` を渡すと WebContents 背景が不透明になり材質が
  隠れる → 透過オン時は `backgroundColor` を渡さない。Electron ソースで確認済み。
- **リスク**: 実行時トグルで材質は変わるが背景が残る → `setBackgroundColor` で
  明示的に揃える。
- **リスク**: 半透明で可読性低下 → 面ごとに alpha を段階化し、文字/ボーダーは
  不透明のまま。
- **リスク**: テーマごとのトークン差異で崩れる → 定義済みトークンのみを対象に
  し、未定義はスキップ。
- **リスク**: Windows acrylic は本環境（macOS）で目視検証不可 → 純ロジックを
  単体テストで担保し、no-op フォールバックを実装。

## Rollout or rollback notes

- 既定は `false`（無効）なので既存ユーザーへの影響なし。
- 破壊的変更・データ移行なし。問題時は本ブランチを revert 可能。

## Open questions

- なし（トグル名・alpha はユーザー確認済み）。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created
- [x] Verification artifact created
- [x] Test artifact created
- [x] PR created

## Verification result

- `pnpm run typecheck` 成功。
- `pnpm run lint` exit 0（既存 warning のみ、新規 error なし）。
- `pnpm run test` = 20 files / 253 tests すべて成功（+1 file / +16 tests）。
- Storybook プロジェクト = `SettingsModal.stories.tsx` 7 tests + `Editor.stories.tsx`
  5 tests 成功（Playwright headless chromium を導入して実行）。`Editor` の
  `TransparentGutter` がガター透明の回帰を担保する。
- `pnpm run build`（electron-vite）exit 0。
- 変更ファイルのみ `oxfmt` 適用済み（`format:check` の既存未整形
  docs 4 件 + `useCodeMirror.ts` は本変更対象外の既存 debt）。
