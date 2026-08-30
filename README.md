# Note App (desktop)

Electron（electron-vite）+ React + TypeScript のデスクトップノートアプリ。

- Markdown エディタ（Vim キーバインド対応）とリアルタイムプレビュー
- テーマ／プラグイン機構（`disabled_plugins` で切り替え可能）
- 設定は JSON で保存（下記参照）

## 設定ファイル

設定は `$XDG_CONFIG_HOME/note-app/settings.json`（`XDG_CONFIG_HOME` 未設定時は
`~/.config/note-app/settings.json`）に保存されます。ノートフォルダ、テーマ、
フォント、プラグイン有効化、Vim モードを保持します。ファイルが破損している
場合は `settings.json.bak` に退避され、次回起動時にデフォルトで再作成されます。

現在のところノート本文はメモリ上のみで、ローカルファイルへの永続化や Git 連携は
搭載されていません。データ同期機能は以降のリリースで実装予定です。

## 開発環境

- Node.js (>= 20) / pnpm
- Electron / electron-vite

```bash
pnpm install
```

## 開発コマンド

| コマンド                                    | 内容                                           |
| ------------------------------------------- | ---------------------------------------------- |
| `pnpm run dev`                              | 開発モード起動（HMR）                          |
| `pnpm run start`                            | ビルド済みアプリのプレビュー                   |
| `pnpm run build`                            | プロダクションビルド（`out/` に出力）          |
| `pnpm run build:unpack`                     | ビルド + 展開済みアプリの生成（`dist/`）       |
| `pnpm run build:dist`                       | ビルド + インストーラの生成（`dist/`）         |
| `pnpm run typecheck`                        | 型チェック（main / preload + renderer）        |
| `pnpm run lint`                             | Oxlint                                         |
| `pnpm run format` / `pnpm run format:check` | oxfmt 整形 / 検証                              |
| `pnpm test`                                 | Vitest（main / renderer）                      |
| `pnpm run storybook`                        | Storybook の起動                               |
| `pnpm run db:*`                             | Drizzle 関連（スキーマ・マイグレーション管理） |

## 構成

- electron-vite 標準レイアウト: `src/main`（メインプロセス）、`src/preload`
  （contextBridge）、`src/renderer`（UI）
- UI 用プラグインは `src/renderer/src/plugins/` に集約、テーマパックは
  `plugins/theme-*` で提供
