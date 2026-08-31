# Walkthrough: Tauri → Electron 移行（electron-vite）＋ Git/ローカル保存機能の削除

- Date: 2026-08-31
- Plan: docs/plans/archive/2026-08-30-electron-migration.md
- Branch: refactor/electron-migration
- Diff size: 164 files changed, +3,358 / −10,457（大半は `src/` → `src/renderer/src/` の rename と `src-tauri/` 削除）

この walkthrough は PR レビュー補助用。スライス順に何を変えたかを追える。

## 全体像

| Slice | 主な成果 | 主なコミット |
| ----- | -------- | ------------ |
| 1 | electron-vite 基盤（main/preload/renderer、tsconfig 分割、`out/` 出力） | `chore(electron): add electron-vite scaffold` |
| 2 | メインプロセス + preload（`settings:read/update` IPC、snake_case 永続化） | `feat(electron): add settings IPC` |
| 3 | renderer を `src/renderer/` へ移動、Git/カレンダー/画像/サイドバー削除、App 縮小 | `refactor(electron): move renderer and drop git/local persistence UI` |
| 4 | `src-tauri/` 削除、vitest node プロジェクト + settings unit test、lint/format 整合 | `chore(electron): drop src-tauri and add vitest node project` |
| 5 | `electron-builder.yml` + README、`build:unpack` パッケージング確認 | `chore(electron): add electron-builder config` |
| 6 | 総合検証 + ドキュメント（プラン/報告書/tech-debt/AGENTS.md 整合） | 複数（docs コミット群） |

## Slice 1 — electron-vite 基盤

- `electron.vite.config.ts`（main/preload: デフォルト、renderer: react + tailwind + `@`→`src/renderer/src`）
- `src/main/index.ts`: BrowserWindow（1200x900, min 600x400, macOS `hiddenInset`）、`windowOpenHandler`→`shell.openExternal` + deny
- `src/preload/index.ts`: `contextBridge` で `readSettings`/`updateSettings` のみ公開
- `src/renderer/index.html` + 最小 React エントリ
- tsconfig を node（main/preload）/web（renderer/plugins）に分割。`pnpm run typecheck` を実効化（旧は no-op）
- `.gitignore` に `out/`, `dist/`, `*.tsbuildinfo`
- **設計判断**: `electron-vite@6.0.0-beta.1`（vite ^8 peer に合わせて採用、計画に Deviation 記録）

## Slice 2 — 設定 IPC（Tauri settings.rs の移植）

- `src/main/settings.ts`: `defaultSettings` / `mergeSettings`（partial + sanitize + clamp 6-120） / `toCamel`/`toSnake` / `readSettingsRaw`（破損時 `.bak` 退避 + null） / `saveSettings`（tmp → rename アトミック書き込み） / `loadSettings` / `updateSettings`
- ディスク形式は Tauri と同一（`$XDG_CONFIG_HOME/note-app/settings.json`, snake_case）。レンダラーへは camelCase
- IPC: `settings:read` / `settings:update`
- 型: `SettingsPatch`（部分 font settings 許容）を main 側で定義

## Slice 3 — renderer 移動と機能削除

- `git mv` で `src/` → `src/renderer/src/`（`index.html` は `src/renderer/` 直下）
- **削除**: `components/git/`・`components/calendar/`・`components/image/`・`layout/{NoteSidebar,NoteTab,TreeItem}`・`ui/NewNoteModal`・`hooks/useImageDrop`・`lib/{tauri-api,asset-url,image-import}`（+ 各 stories）
- **再構成**:
  - `App.tsx`: 単一インメモリノート + 設定モーダルのみに縮小。bootstrap で設定読込 → レガシー localStorage があれば seed して移行・クリア
  - `useAppShortcuts`: ⌘S（Save→ステータス表示のみ）/⌘,（設定）/⌘P（表示切替）/Esc のみ
  - `MarkdownEditor`: 新しい props（title/content/viewMode/vim/view around）、split 時スクロール同期維持
  - `Header`: props なしのドラッグバー（`[-webkit-app-region:drag]`）。`data-tauri-drag-region` 撤去
  - `Preview`: パイプライン無変更のまま `asset-url` 記述のみ除去
  - `plugins/index.ts`: パック組み込みを新相対パスに統一、`plugins/theme-*` の import パス修正
- `env.d.ts`（vite/client）と `global.d.ts`（`window.api`）を新設

## Slice 4 — src-tauri 削除とツール連携

- `git rm -r src-tauri/`（Rust バックエンド全体）、旧 `vite.config.ts` 削除
- `vitest.config.ts` に node プロジェクト（`src/main/**/*.test.ts`）を追加、`package.json` に `test` script
- `src/main/settings.test.ts`: 設定マージ・clamp・snake_case 永続化・.bak 退避・復元の 10 テスト
- Staged 差分を検証し、oxfmt 整形（markdown newline 等）も反映

## Slice 5 — パッケージングと README

- `electron-builder.yml`: `appId com.makky.note-app`、`productName: Note App`、`files: out/**`, `resources/**`、mac dmg/zip + win nsis + linux AppImage/deb
- `package.json` に `description`/`author` 追加（builder 警告解消）
- `README.md` を Electron 版に書き換え（コマンド表・設定ファイル説明・今後の同期予定）
- `pnpm run build:unpack` で `dist/mac-arm64/Note App.app` 生成・起動を確認（未署名）

## Slice 6 — 検証とドキュメント

- 監査（grep）: tauri 参照・旧 window.api・画像/ローカル保存残骸 → すべて CLEAN
- 検証一式: typecheck / lint / format:check / build / build-storybook / vitest 14ファイル 58件 / `pnpm dev` 起動 / パッケージ版起動
- 報告書: self-review / verify / test / cross-review triage + evidence logs + tech-debt 更新
- `AGENTS.md` の commit type 一覧を hook 実態に合わせて修正

## レビュー時の注目ポイント

- `src/main/settings.ts`（Tauri 互換ロジックの内容確認）
- `App.tsx` の bootstrap（legacy seed 移行）と設定永続化パス
- `electron-builder.yml` / `package.json` scripts
- `.storybook/main.ts`（`@` エイリアスと stories glob の新レイアウト対応）

## 残課題（tech-debt へ記録済み）

- electron-vite 6.0.0-beta.1 のピン → 6系安定版で upgrade
- preload/renderer の設定型共有（shared 型整備）
- `lib/types.ts` の旧ノート型（`TreeNode`/`EditorTab`）整理
- renderer の `window.api.updateSettings` fire-and-forget（エラー境界）
- クロスレビュー WORTH_CONSIDERING 8件（トリアージ報告書を参照）