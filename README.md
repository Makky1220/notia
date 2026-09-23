# Note App Desktop

Electron 製の Markdown ノートアプリ。ノートはローカル SQLite（`node:sqlite` + FTS5 全文検索）に保存されます。

## Storage

- ノート・フォルダ・設定は `app.getPath('userData')/notes.db`（SQLite, WAL モード）に保存されます
- ノート本文は FTS5（trigram トークナイザ）で全文検索できます（3 文字未満のクエリは LIKE フォールバック）
- 設定（theme / font / plugin / keymap）はユーザー設定行（`settings` テーブルの `local` 行）に保存され、JSON ファイルは使われません
- 旧 vault（.md 直書き）からの自動移行は行いません。サイドバー下部のインポートボタンから Markdown フォルダを手動インポートできます（エクスポートも同様）
- 日次ノートは `daily/YYYY-MM-DD` として DB 内フォルダに作成されます（カレンダータブから操作）

## Development commands

- **Install**: `pnpm install`
- **Build**: `pnpm run build`
- **Format**: `pnpm run format`
- **Format:Check**: `pnpm run format:check`
- **Lint**: `pnpm run lint`

## Architecture

- `src/main/` — Electron メインプロセス（SQLite repositories、IPC ハンドラ、Markdown import/export）
- `src/preload/` — `window.api` ブリッジ（IPC サーフェス + 型）
- `src/renderer/` — React UI（NoteSidebar / MarkdownEditor / DailyCalendar / SettingsModal）
- `backend/` — Cloudflare Workers 同期 API + 認証（M2 で追加予定）