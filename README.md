# Note App Desktop

Electron 製の Markdown ノートアプリ。ノートはローカル SQLite（`node:sqlite` + FTS5 全文検索）に保存されます。

## Storage

- ノート・フォルダ・設定は `app.getPath('userData')/notes.db`（SQLite, WAL モード）に保存されます
- ノート本文は FTS5（trigram トークナイザ）で全文検索できます（3 文字未満のクエリは LIKE フォールバック）
- 設定（theme / font / plugin / keymap）はユーザー設定行（`settings` テーブルの `local` 行）に保存され、JSON ファイルは使われません
- 旧 vault（.md 直書き）からの自動移行は行いません。サイドバー下部のインポートボタンから Markdown フォルダを手動インポートできます（エクスポートも同様）
- 日次ノートは `daily/YYYY-MM-DD` として DB 内フォルダに作成されます（カレンダータブから操作）

## Sync & Auth (Turso + Better Auth)

ローカル SQLite がソース・オブ・トゥルースです。`backend/`（Cloudflare Workers + Hono + Turso）を認証・同期サーバーとして使い、ノート / フォルダ / 設定を Turso ミラーへ自動同期します。

- **認証**: Better Auth（Google / GitHub OAuth のみ）。ログインはヘッダー右端のアカウントメニューから。OAuth はシステムブラウザで開き、`com.note-app.app://` ディープリンクでアプリに復帰します（任意ログイン: ログインしなくてもローカル利用は可能）
- **同期プロトコル**: サーバーは `changes` テーブルに seq を採番して変更ログを保持。pull（`since` カーソル）、push は更新日時（`updated_at`）による LWW で、サーバーが新しい場合は rejected として返しクライアントがサーバー版を上書き適用します（マージ UI はありません）
- **トリガー**: ローカル変更は 2.5 秒 debounce で push、起動時・ウィンドウフォーカス時・ログイン時に pull（30 秒 throttle）。オフライン時は exponential backoff（最大 60 秒）で再試行します
- **設定の同期**: アカウントに紐づく設定行も同期されます（theme / keymap / font / plugin）。別端末の変更が当てられた場合、UI が即時反映されます

### バックエンドの起動（開発時）

```bash
cd backend
cp .dev.vars.example .dev.vars        # TURSO_URL / TURSO_AUTH_TOKEN / BETTER_AUTH_SECRET / OAuth client_id・secret を設定
pnpm exec wrangler dev                # 既定では http://localhost:8787
```

- アプリ側は既定で `http://localhost:8787` を参照します。本番は `NOTE_APP_AUTH_URL` 環境変数でデプロイ先 URL を指定してください
- 初回アクセス時に better-auth テーブル + 同期テーブルを冪等に作成します（`ensureSchema`）
- sign-in ページは `backend/web`（Vite）で、`pnpm --filter backend web:build` でビルドし、`wrangler.toml` の `assets` バインディングから配信されます

### 実機 E2E（未実施）

Turso と Google / GitHub OAuth の認証情報が用意され次第、以下を実施する必要があります（M0 スパイクレポートに詳細あり）

- OAuth → ディープリンク復帰 → セッション永続化（`better-auth/electron`）
- 2 端末間の push / pull 収束（更新日時 LWW・ソフトデリート・設定同期）

## Development commands

- **Install**: `pnpm install`
- **Build**: `pnpm run build`
- **Format**: `pnpm run format`
- **Format:Check**: `pnpm run format:check`
- **Lint**: `pnpm run lint`

## Architecture

- `src/main/` — Electron メインプロセス（SQLite repositories、IPC ハンドラ、Markdown import/export、同期エンジン `sync/`）
- `src/preload/` — `window.api` ブリッジ（IPC サーフェス + 型）
- `src/renderer/` — React UI（NoteSidebar / MarkdownEditor / DailyCalendar / SettingsModal / AccountMenu）
- `backend/` — Cloudflare Workers 同期 API + 認証（Better Auth + Hono + Turso、sign-in ページ含む）
