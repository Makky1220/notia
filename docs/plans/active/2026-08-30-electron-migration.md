# Tauri → Electron 移行（electron-vite）＋ Git/ローカル保存機能の削除

- Status: In Progress
- Owner: Claude Code
- Date: 2026-08-30
- Related request: 今ある変更をそのままに、tauri から electron（electron-vite by alex8088）に移行
- Related issue: N/A
- Type: refactor
- Branch: refactor/electron-migration

## Objective

Tauri v2 ベースのデスクトップアプリを、electron-vite（alex8088）構成の Electron アプリへ移行する。同時に、Turso + Drizzle へのデータ層移行（次PR）を見据えて **Git 機能とローカルファイル保存機能を削除**する。残す機能はマークダウンエディタ（CodeMirror）+ プレビュー + アプリ設定（テーマ/フォント/プラグイン/Vim）のみ。

現行のローカル保存・Git はすべて Rust（`src-tauri/`）に実装されているため、`src-tauri/` 全体の削除と、必要最小限の IPC（設定の読み書きのみ）を Electron メインプロセスに移植する。

## Scope

### 1. Electron / electron-vite 基盤

- `electron-vite`（alex8088、v5 stable）の**標準レイアウト**に合わせる：
  - `src/main/` … Electron メインプロセス（新規）
  - `src/preload/` … preload / contextBridge（新規）
  - `src/renderer/` … 現行の Web アプリ（`index.html` + `src/`）を移動
    - `index.html` → `src/renderer/index.html`
    - `src/` の各モジュール → `src/renderer/src/`（`@`エイリアスを `src/renderer/src` 向けに変更）
- `electron.vite.config.ts` を新設（main/preload/renderer の 3 セクション、tailwind プラグイン、`@` エイリアス、react プラグイン）
- `package.json`：
  - スクリプト変更：`dev` → `electron-vite dev`、`build` → `electron-vite build`、`start`（`electron-vite preview`）追加、`build:unpack` / `build:dist`（electron-builder パッケージング）追加、`test`（`vitest run`）追加
  - 依存追加：`electron`、`electron-vite`、`@electron-toolkit/preload`（任意）、`electron-builder`（devDeps）
  - 依存削除：`@tauri-apps/api`、`@tauri-apps/cli`
  - **drizzle/libsql 関連スクリプトと依存（`@libsql/client`, `dotenv`, `drizzle-orm`, `drizzle-kit`, `db:*` スクリプト）は現状維持**
- tsconfig 分割：main/preload 用（Node ターゲット）+ renderer 用（現行 `tsconfig.web.json` を継承しパス調整）
- `.gitignore`：electron-vite のビルド出力（`out/**`、`dist/**`）を反映

### 2. Electron メインプロセス（`src/main/`）

- `BrowserWindow` 生成：タイトル "Note App"、1200x900、最小 600x400、macOS は `titleBarStyle: 'hiddenInset'` 相当（現行 Tauri の Overlay に近い見た目）
- IPC ハンドラ（`ipcMain.handle`）：
  - `settings:read` … `src-tauri/src/commands/settings.rs` の `load_settings` 相当（`~/.config/note-app/settings.json`、デフォルト値、壊れたファイルは `.bak` に退避）
  - `settings:update` … `update_settings` 相当（部分マージ + サニタイズ + 一時ファイル書き換え → rename のアトミック書き込み）
- 旧 `file.rs` のファイル操作（select/read/save/delete/rename/tree/folder/import_image/resize_window）、`daily_note.rs`、`git.rs` は **移植しない**
- 画像アセット配信（`asset://` プロトコル）は不要となるため未実装

### 3. preload（`src/preload/`）

- `contextBridge.exposeInMainWorld('api', …)` で `window.api` を提供
- 公開メソッドは **`readSettings` / `updateSettings` のみ**（`ipcRenderer.invoke` をラップ）
- `webUtils.getPathForFile` 等は不要（画像ドロップ削除のため）

### 4. renderer 整理（`src/renderer/src/`）

- 削除する UI・フック：
  - `NoteSidebar`（file/git/calendar タブ）、`TreeItem`
  - Git 系：`components/git/`・`hooks` / `App` 内の git status 表示・`GitPanel`・`DiffView`
  - カレンダー：`components/calendar/`
  - 画像系：`components/image/`・`hooks/useImageDrop.ts`
  - `components/ui/NewNoteModal`、フォルダ選択まわり
  - `lib/tauri-api.ts`（`window.api` は preload 供給へ置換）、`lib/asset-url.ts`（ローカル画像と共に削除）
  - `lib/image-import.ts`（画像インポート削除）
- 維持する UI・ロジック：
  - `MarkdownEditor`（CodeMirror + Vim）、`MarkdownToolbar`、`Preview`（GFM/katex/mermaid/gemoji/sanitize）、`CodeBlock`、`KatexMath`、`MermaidDiagram`
  - `SettingsModal` / `PluginManager`（テーマ/フォント/プラグイン/Vim 設定）
  - `Header`、`Button`、`ContextMenu`、`FontInput` など汎用 UI
  - テーマ/プラグイン/フォント（`plugins/`、`lib/fonts.ts`、`styles/`）
- `App.tsx` の再構成：
  - `folderPath`/`folderTree`/`gitStatus`/`isGitRepo`/`imagePreview`/日次ノート状態を削除し、エディタ + プレビュー + 設定モーダルのみの状態に縮小
  - ノートの実体は **インメモリの単一ノート（永続化なし・仮タイトル）** とし、Turso+Drizzle 統合（次PR）で置き換える
  - ウィンドウドラッグ領域：`data-tauri-drag-region` を取り除き、Electron の `-webkit-app-region: drag`（現存の `WebkitAppRegion` スタイル）に依存する形へ CSS を微調整
- ショートカット（`useAppShortcuts`）：`⌘S`（Save → 仮メモ/ステータス表示のみ）、`⌘,`（設定）、`⌘P`（表示モード切替）等、残存機能に対応するものだけ維持

### 5. src-tauri と関連ファイルの削除

- `src-tauri/` ディレクトリ全体（Cargo、Rust commands、capabilities、icons、`docs/`）を削除。Git 履歴に残るためロールバック可能
- `vitest.config.ts` / `.storybook/` / `tsconfig*.json` を新レイアウト（`src/renderer/`）に合わせて更新
- 削除対象コンポーネントの Storybook ストーリー（`useImageDrop.stories.tsx`、`image-import.stories.tsx`、`asset-url.stories.tsx` 等）を削除

### 6. パッケージング・ドキュメント

- `electron-builder.yml`（electron-vite の標準構成と共存）を新設：appId `com.makky.note-app`、macOS アプリ名
- `README.md` の `pnpm dev` / ビルド手順を Electron 向けに更新

## Non-goals

- **Turso/Drizzle によるノート同期の実装**（次PRで実施。schema.ts は残すが使わない）
- ローカルファイルベースのノート保存・フォルダ選択・日次ノート・画像インポートの再導入
- Git 機能の復活（`simple-git` 等の代替ライブラリを入れない）
- macOS notarization / 署名の完全な設定（electron-builder の基本設定のみ）
- フロントエンドの機能追加・リファクタリング（削除以降のロジックは現状維持）

## Assumptions

- electron-vite **6.0.0-beta.1** を採用（Deviation: 当初 v5 stable 想定だったが、v5 の peer は vite ^5||^6||^7 でリポジトリの `vite@^8.1.5` と不整合。vite 7 へのダウングレードは `@vitejs/plugin-react@^6`（vite ^8 必須）等へ波及するため、vite ^8 を peer に持つ 6.0.0-beta.1 を採用）
- Electron は最新 stable を使用（バージョンは `pnpm install` 時の lock に依存）
- 設定の保存形式は Tauri 版と同一（`$XDG_CONFIG_HOME/note-app/settings.json`、壊れた場合は `.bak` 退避）とし、ユーザーの既存設定を引き継ぐ
- 既存ユーザーデータ（ノートの md ファイル・git リポジトリ）はディスク上に残る（削除はコードベースのみ）
- 移行PRではエディタの永続化は行わない（メモリ内のみ）。同期は次PR

## Affected areas

| ファイル/ディレクトリ                                      | 変更                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------- |
| `src-tauri/**`                                             | 削除（Rust バックエンド全体）                                 |
| `src/main/`, `src/preload/`                                | 新規（Electron メインプロセス / contextBridge）               |
| `src/renderer/`                                            | 新規（現行 Web アプリを移動）                                 |
| `index.html`                                               | `src/renderer/index.html` へ移動                              |
| `src/` （旧renderer）                                      | `src/renderer/src/` へ移動・整理                              |
| `electron.vite.config.ts`                                  | 新規                                                          |
| `electron-builder.yml`                                     | 新規（replace `tauri.conf.json`）                             |
| `package.json`                                             | スクリプト・依存（electron 系追加、tauri 削除、drizzle 維持） |
| `pnpm-lock.yaml`                                           | 依存更新                                                      |
| `tsconfig.json`, `tsconfig.web.json`                       | main/preload/renderer 向けに分割調整                          |
| `vitest.config.ts`, `.storybook/`                          | パス更新 + 削除ストーリー整理                                 |
| `README.md`                                                | 実行・ビルド手順更新                                          |
| `src/lib/tauri-api.ts`, `src/global.d.ts`                  | 削除 / 縮小（`window.api` は preload 由来に）                 |
| `drizzle.config.ts`, `src/db/schema.ts`, `db:*` スクリプト | 変更なし（ベース（main）にコミット済み）                      |

## Design decisions

- **未コミット変更（drizzle/libsql 基盤）の扱い**：`main` に先にコミット済み（`8bfdefb chore(db): add drizzle-kit and libsql scaffold for Turso`）。移行ブランチはこれをベースに作成。
- **electron-vite のバージョン**：**6.0.0-beta.1**（2026-08-30 決定）。理由は Assumptions の Deviation メモ参照。beta のためピン留めし、6系安定版リリース後に上げる予定を tech-debt へ記録する。
- **Git 実装**：**実装しない**。次PRの Turso+Drizzle 移行により Git/ローカル保存は不要のため、Git タブ・全 Git コマンド・`simple-git`等の依存を入れない。
- **Turso+Drizzle 同期の範囲**：このPRでは削除のみ。接続・同期実装は次PR（本PRで schema と接続設定 `drizzle.config.ts` は既にベース済み）。
- **残す機能**：エディタ + プレビュー + 設定のみ。カレンダー・画像表示はローカル保存前提のため削除。
- **諸設定の実装**：既存 `~/.config/note-app/settings.json` の形式・挙動（デフォルト値、部分マージ、`settings.json.bak` 退避、一時ファイル+rename のアトミック書き込み）を Electron メインプロセスに移植。`electron-store` 等は導入しない（既存設定ファイルとの互換を優先）。

Critical forks: None（上記はすべてユーザーとの合意済み。残りの選択（設定ストレージ形式等）は合理的なデフォルトで確定）

## Acceptance criteria

- [ ] `pnpm install` 後に `pnpm dev` で Electron ウィンドウが起動し、Editor + プレビューが表示される
- [ ] マークダウン編集・プレビュー（GFM / katex / mermaid / gemoji / sanitize）が Tauri 版と同等に動作する
- [ ] Vim モードトグルが動作する
- [ ] 設定モーダルでテーマ/フォント/プラグイン/Vim の変更が `~/.config/note-app/settings.json` に保存され、再起動後も復元される
- [ ] Git UI（`components/git/`）と全 Git IPC が存在しない
- [ ] ローカル保存機能（ファイルツリー、フォルダ選択、日次ノート、画像インポート、`asset://`）が存在しない
- [ ] `window.api` が `readSettings` / `updateSettings` のみ公開である（`global.d.ts` も同期）
- [ ] `src/renderer/` 内に `@tauri-apps` への import が存在しない
- [ ] `src-tauri/` ディレクトリが存在しない
- [ ] `pnpm run typecheck` / `pnpm run lint` / `pnpm run format:check` が通る
- [ ] `pnpm run build`（electron-vite build）が成功する
- [ ] 残存コンポーネントの Storybook がビルド可能で、Vitest の既存テストが通る
- [ ] drizzle 系スクリプト（`db:generate` 等）と `src/db/schema.ts` が無変更で残る

## Implementation outline

1. **Slice 1: electron-vite 基盤の構築**
   - `electron`・`electron-vite`・`electron-builder` を追加し `package.json` スクリプトを変更
   - `electron.vite.config.ts` を新設し、`src/main/index.ts`・`src/preload/index.ts`・`src/renderer/index.html` の最小構成で起動確認
   - tsconfig を main/preload/renderer 用に分割
2. **Slice 2: メインプロセス + preload**
   - `src/main/index.ts`：BrowserWindow 生成、`settings:read` / `settings:update` の IPC ハンドラ（settings.rs の挙動を移植）
   - `src/preload/index.ts`：`contextBridge` で `window.api`（readSettings / updateSettings）を公開
   - `src/global.d.ts` を縮小
3. **Slice 3: renderer 移動と整理**
   - 現行 `index.html` + `src/` を `src/renderer/` 配下へ移動し、`@` エイリアス・import を調整
   - App.tsx をエディタ + プレビュー + 設定のみの構成に再構成（サイドバー/Git/カレンダー/画像/フォルダ選択を削除）
   - `useAppShortcuts` を残存機能に合わせて縮小
   - `useImageDrop`・`ImagePreviewModal`・`NewNoteModal`・`asset-url`・`image-import`・`tauri-api` を削除
4. **Slice 4: src-tauri 削除とツール連携**
   - `src-tauri/` と `@tauri-apps/*` 依存を削除
   - `vitest.config.ts` / `.storybook/` / `tsconfig.web.json` を新パスに更新、削除ストーリーを整理
   - `.gitignore` に electron ビルド出力を追記
5. **Slice 5: パッケージングとドキュメント**
   - `electron-builder.yml` 新設、`pnpm run build` + パッケージング確認
   - `README.md` の実行/ビルド手順を更新
6. **Slice 6: 検証**
   - lint / format:check / typecheck、grep 監査（tauri 残存なし）、Storybook ビルド、Vitest、electron-vite build、手動スモーク（起動・編集・プレビュー・設定永続化）

## Verify plan

- Static analysis checks:
  - `pnpm run typecheck` / `pnpm run lint` / `pnpm run format:check`
  - `grep -rE "@tauri-apps|src-tauri|data-tauri-drag-region" src electron.vite.config.ts` が空
  - `grep -nE "window\.api\.(git|readDirectoryTree|selectFolder|readNote|saveNote|createNote|deleteNote|renameNote|createFolder|deleteFolder|renameFolder|listDailyNotes|createDailyNote|importImage)"` が空
  - `pnpm run build`（electron-vite build）成功
- Spec compliance criteria to confirm:
  - `window.api` の公開メソッドが `readSettings` / `updateSettings` のみ
  - 設定の読み書きが Tauri 版と同一ファイル・同一形式（`~/.config/note-app/settings.json`）で動作
  - Git / ローカル保存に関わるコンポーネント・IPC が一切残っていない
  - drizzle 系（`db:*` スクリプト、`drizzle.config.ts`、`src/db/schema.ts`）が無変更
- Documentation drift to check:
  - `README.md` のインストール・実行・ビルド手順
  - `.claude/` 等で Tauri を参照する記述（あれば更新）
- Evidence to capture:
  - lint / format / typecheck の実行出力
  - 残存コード grep 監査のログ（以上 → 空）
  - electron-vite build 出力
  - 手動スモークの確認メモ（起動 / 編集 / プレビュー / 設定永続化）

## Test plan

- Unit tests:
  - 設定マージ・サニタイズ（font size clamp、空フォント名フォールバック）のロジックを Vitest で移植テスト
  - 既存のマークダウンパイプライン関連テスト（存在すれば）を新パスで継続
- Integration tests:
  - `pnpm dev` での手動スモーク：ウィンドウ起動、エディタ編集、プレビュー描画、設定変更→`settings.json` 反映、アプリ再起動で復元
  - Storybook（残存ストーリーのビルドと表示）
- Regression tests:
  - 既存 Vitest/Storybook スイートが新レイアウトでパス（削除対象はストーリーごと削除）
  - 設定ファイル互換：Tauri 版で作った `settings.json` を Electron 版が読み込める
- Edge cases:
  - `settings.json` 破損 → `.bak` 退避 + デフォルト生成
  - 不正な font size（6 未満 / 120 超）のクランプ
  - 単一ノート（メモリ内）の新規 → 編集 → 再編集
- Evidence to capture:
  - Vitest / Storybook の実行ログ
  - 手動スモークメモ（設定ファイルの中身の取得例）

## Risks and mitigations

| Risk                                            | Likelihood | Impact | Mitigation                                                                                                          |
| ----------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------- |
| electron-vite v5 と vite@8 の互換性             | Low        | Medium | 事前に `pnpm install` と最小構成起動で確認。問題があれば electron-vite が bundle する vite に合わせてバージョン調整 |
| renderer 移動による import/パス修正漏れ         | Medium     | Medium | `@` エイリアスと相対 import を tsc/vite のエラーで網羅的に検出。移動は Slice 3 で機械的に実施                       |
| 設定互換（snake_case/camelCase 変換）の崩れ     | Low        | Medium | main 側で camel→snake 変換を維持（現行 `tauri-api.ts` の変換を main 側へ移す）し、スモークで読み書き確認            |
| Electron のドラッグ領域が効かない               | Low        | Low    | `data-tauri-drag-region` 削除後、`-webkit-app-region: drag`/`no-drag` で代替しスモーク                              |
| 削除しすぎてエディタが動作しない中間状態が残る  | Low        | Medium | Slice 3 で App 再構成を1スライスに固めて検証。メモリ内単一ノートで最低限の動作を担保                                |
| main に DB スキャフォールドをコミットした副作用 | Low        | Low    | 独立したスコープのコミット。不都合があれば revert 可能（`8bfdefb`）                                                 |

## Rollout or rollback notes

- **ロールアウト**: スライスを main/preload → renderer → 削除 → パッケージングの順で進め、常に `pnpm dev` で動作確認できる状態を保つ
- **ロールバック**: ブランチ分離（`refactor/electron-migration`）のため、デフォルトブランチの Tauri 版へ戻れる。`src-tauri` は git 履歴に残る
- **データ影響**: 既存ノート（md ファイル）・Git リポジトリはディスク上に残る。削除範囲はコードベースのみ。設定 `settings.json` の形式は不変

## Open questions

- なし（次PRの Turso+Drizzle 統合設計時に、ノートの実体・カレンダー・画像アセットの持ち方を別途決める）

## Progress checklist

- [x] Plan reviewed
- [x] Branch created（refactor/electron-migration）
- [x] Implementation started
- [x] **Slice 1〜5 完了**（各スライスでコミット済み。Slice 5 のパッケージング確認は `build:unpack` で実施・`dist/mac-arm64/Note App.app` 起動確認済み）
- [x] **Slice 6 検証完了**（typecheck / lint / format:check / build / Vitest 14 files 58 tests / Storybook ビルド+13ストーリー / 開発 Preview スモーク起動 / パッケージ版スモーク起動 すべて合格）
- [x] Review artifact created（self-review-2026-08-31-electron-migration.md）
- [x] Verification artifact created（verify-2026-08-31-electron-migration.md + `docs/evidence/verify-2026-08-31-014059.log`）
- [x] Test artifact created（test-2026-08-31-electron-migration.md + `docs/evidence/test-2026-08-31-electron-migration.log`）
- [x] PR created

## Deviations（実装中に判明した計画からの逸脱）

- **コミット type 制約**：`scripts/commit-msg-guard.sh` は `build` / `style` / `revert` を不許可（許可: `feat` `fix` `refactor` `docs` `test` `chore` `perf` `ci` `wip`）。このためパッケージング関連コミットは `chore(electron): …` を用い、`AGENTS.md` の「Allowed types」記載（build/style/revert 含む）は実態とズレている → /sync-docs で修正済み。
- **Vitest 設定**：storybook プロジェクトに加えて `main` プロジェクト（node 環境、`src/main/**/*.test.ts`）を追加。`package.json` に `test` スクリプトを新設。
- **Storybook パス**：`src/` 直下 → `src/renderer/src/` 移動に伴い `.storybook/main.ts`（stories glob と `@` エイリアス）と `preview.tsx`（CSS/plugins import）を更新（Slice 6 で検出・修正）。
- **package.json に `description` / `author` を追加**（electron-builder の警告解消）。
- oxygen-fmt（oxfmt）が markdown テーブルや JSON も整形対象のため、README ・package.json 等も整形差分が発生（コミット済み）。
