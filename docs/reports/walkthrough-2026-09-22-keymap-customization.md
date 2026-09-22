# Walkthrough: keymap customization

- Date: 2026-09-22
- Plan: docs/plans/active/2026-09-22-keymap-customization.md
- Branch: feat/keymap-customization
- Base: main (`090fe2cf09fc1eb4ca7b0daa8d59a8918d3cb8a9`)
- Diff: 34 files, +2,815 / -60
- Commits: 15 (4 feat slices + 1 test slice + 10 plan/report bookkeeping)

## 変更の目的

設定モーダルからショートカットキー（キーマップ）をカスタマイズできるようにする。
アプリ操作 8 種 + エディタ書式コマンド 9 種（計 17 アクション）に対し、デフォルトキーを提供し、
ユーザーの上書きのみを `settings.json` の `keymap` フィールドに永続化する。

## 変更領域（レビュー順）

### 1. 共有基盤（スライス 1: `a3071c4`）

- `src/shared/keymap.ts`（新規 355 行）: コンボの parse/normalize/format/match/resolve。
  `matchesCombo` は `mod` → macOS では Cmd、それ以外では Ctrl に解決（strict modifier parity）。
  レイアウト非依存マッチのため物理キー `e.code`（`physicalKeyCandidates`）を優先。
  `comboFromEvent`（キーキャプチャ用、mac では meta→mod、他では ctrl→mod、Windows では Meta 単独を拒否）。
- `src/shared/keymap-catalog.ts`（新規 132 行）: `KEYMAP_ACTIONS`（17 アクション: id/label/scope/defaultCombo/カテゴリ順）、`DEFAULT_KEYMAPS`、`KEYMAP_ACTION_IDS`。
- エイリアス: `electron.vite.config.ts` / `tsconfig.node.json` / `tsconfig.web.json` / `.storybook/main.ts` に `#shared` 追加（後者は story テスト用の追加デビエーション）。

### 2. 振る舞いレイヤー（スライス 2: `905ecbd`）

- `src/renderer/src/hooks/useKeymapDispatcher.ts`（新規 90 行）: **単一の window レベル keydown ディスパッチャ（capture フェーズ）** が `app.*` と `editor.*` の両方を処理。
  CodeMirror の keymap には注入しない（プラン記録済みの意図的な偏差）。capture フェーズが要: CodeMirror の contentDOM バブルハンドラより先に実行し、`preventDefault` + `stopPropagation` で `mod+b` の二重適用を防ぐ。
  修正子なしコンボは編集可能要素（INPUT/TEXTAREA/contentEditable）フォーカス時にスキップ。
- `src/renderer/src/lib/markdown-commands.ts`（新規 47 行）: ツールバーの `insertMarkdown` を `wrapSelection` + 9 命名コマンドとして移設（ツールバーとキーマップで同一実装を共有）。
- `src/renderer/src/components/editor/MarkdownToolbar/MarkdownToolbar.tsx`: 共通コマンド呼び出しへ置換。
- `src/renderer/src/App.tsx`: キーマップ状態、起動時ロード、永続化 effect、ディスパッチャ配線、旧 Cmd/Ctrl+F ハンドラを `app.search-notes` アクションへ置換、自動保存フラッシュ用 `saveRequest` シグナル。

### 3. UI + 永続化（スライス 3: `ce161f1`）

- `src/renderer/src/components/settings/KeymapSettings/`（新規）: キーキャプチャ UI（録音型）。重複ブロック、無修飾警告、単位リセット（Backspace）、全リセット。
- `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`: Keybindings セクション追加。
- `src/main/settings.ts`: `AppSettings.keymap` + `mergeKeymap` サニタイズ（既知 ID のみ・正規化形式のみ保持、無効値は破棄）。
- `src/preload/index.d.ts`: `AppSettings.keymap` 型追加。

### 4. テスト（スライス 4: `99ccc52`）

- `src/shared/keymap.test.ts` / `keymap-catalog.test.ts` / `markdown-commands.test.ts`: node プロジェクトで unit 化（49 テスト）。
- `useKeymapDispatcher.stories.tsx` / `KeymapSettings.stories.tsx` / `SettingsModal.stories.tsx`: ストーリーテスト 77 テスト（browser プロジェクト）。
- `docs/evidence/keymap-persistence-probe.mts`: Electron e2e プローブ（3 フェーズ: サニタイズ+正規化、再起動復元、全リセット削除）。
- `vitest.config.ts`: `unit`（node）プロジェクト新設 + storybook（browser）既存を維持。

### 5. ドキュメント/報告書（bookkeeping commits）

- プラン（`docs/plans/active/2026-09-22-keymap-customization.md`）: 4 スライス、実装中のデビエーション 4 件を記録。
- 検証レポート: self-review / verify / test / sync-docs / cross-review-triage（`docs/reports/`）。
- README の App settings 記述に `keymap` フィールドを追記、tech-debt の設定ストア項目に部分解消メモ。

## 意図的な設計判断（レビュー時の前提）

1. **単一ディスパッチャ方式**: CodeMirror keymap 注入ではなく、window capture フェーズの 1 経路で全アクション処理。理由: レイアウト非依存・二重適用防止・実装一元化（プラン記録済み偏差）。
2. **上書きのみ保存**: `settings.json` にはデフォルトとの差分のみ。`SETTINGS_VERSION` は 1 のまま（加法的マージでバンプ不要）。
3. **リセット = エントリ削除**: デフォルトに戻すと常に同値になるため正規化時にエントリを削除し最小化。
4. **`#shared` エイリアス二重定義**（`electron.vite.config.ts` / `.storybook/main.ts`）: ストーリーテスト実行に必須。将来的に一元化可能（クロスレビュー WORTH_CONSIDERING #6）。
5. **ネイティブメニュー変更なし**: Electron デフォルトメニューとカタログの衝突がないことをインスペクションで確認（main プロセス変更不要）。

## 已知の未解決事項（cross-review WORTH_CONSIDERING 6 件、いずれも非ブロッカー）

1. ディスパッチャのアクション実行に try/finally がなく、unmount 時に `editorViewRef` がクリアされない（現状 view は destroy されないため no-op 止まり）
2. Windows/Linux で `mod+k` と `ctrl+k` が機能的に重複しうる（UI では到達不能、手書きファイルのみ）
3. キャプチャ開始直後の極小レースで記録中にアクションが発火しうる（人間操作ではほぼ発生しない）
4. 手書きファイルの重複コンボがロード時にも警告されない
5. `resolveKeymap` が正規化前の文字列を返す（保存時に自己修復）
6. `#shared` エイリアスが 2 つのビルド設定に二重定義

詳細: `docs/reports/cross-review-triage-keymap-customization.md`

## 関連レポート

- Self-review: `docs/reports/self-review-2026-09-22-keymap-customization.md`
- Verify: `docs/reports/verify-2026-09-22-keymap-customization.md`
- Test: `docs/reports/test-2026-09-22-keymap-customization.md`
- Sync-docs: `docs/reports/sync-docs-2026-09-22-keymap-customization.md`
- Cross-review triage: `docs/reports/cross-review-triage-keymap-customization.md`
