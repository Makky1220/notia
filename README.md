# Note App Desktop

Electron 製の Markdown ノートアプリ。ノートはローカル SQLite（`node:sqlite` + FTS5 全文検索）に保存されます。

## Storage

- ノート・フォルダ・設定・タグは `app.getPath('userData')/notes.db`（SQLite, WAL モード）に保存されます
- タグはフォルダとは独立した **フラット** な分類軸です（入れ子・親子関係は持ちません）。ノート⇄タグの関連は `note_tags` 行が持ち、その id は `${noteId}:${tagId}` の client 生成複合 id です。削除は `deleted_at` の tombstone で表して他端末へ伝播させ、ノートを削除しても関連行は消さずに残ります（ノートが復活すれば再関連付けされます）。`tags.name` の比較は大文字小文字を区別せず（`COLLATE NOCASE`）、表示は保存された表記のままです。`tags` / `note_tags` は `FOREIGN KEY` を宣言せず、整合性は repository 層で担保します（`notes` / `folders` と同じ方針）。スキーマの詳細は `docs/architecture/data-model.md` を参照
- ノート本文は FTS5（trigram トークナイザ）で全文検索できます（3 文字未満のクエリは LIKE フォールバック）
- 設定（theme / font / plugin / keymap）はユーザー設定行（`settings` テーブルの `local` 行）に保存され、JSON ファイルは使われません
- 旧 vault（.md 直書き）からの自動移行は行いません。サイドバー下部のインポートボタンから Markdown フォルダを手動インポートできます（エクスポートも同様）
- 日次ノートは `daily/YYYY-MM-DD` として DB 内フォルダに作成されます（カレンダータブから操作）
- 削除したノートは **ゴミ箱**（サイドバー 4 つ目の「ゴミ箱」タブ）に移ります。ゴミ箱では一覧（タイトル + 削除日時）・**復元**・**完全削除（purge）**・**空にする**ができます。purge は復元不能で、`purged_at` が立って全端末・サーバーから消えます（下記同期参照）。

## Trash（ゴミ箱）

- ソフト削除（`deleted_at` が立ち、ゴミ箱に現れる）と完全削除（`purged_at` が立ち、どこからも復元不能になる）の 2 段階です
- ゴミ箱一覧は「削除済みかつ purged でない」ノートだけを表示します。復元はゴミ箱から通常一覧へ戻し、他端末へ同期で伝搬します
- 完全削除・空にするは確認ダイアログ付きです。purge 時にそのノートの `note_tags` もまとめて purged / 削除されるため孤児化しません
- **retention**: purge した行の物理削除は retention 後に遅延実行されます。既定 30 日で、設定の `trash.retentionDays` があればそれが優先されます。クライアントは起動時に、サーバーは `scheduled` cron（毎日 03:00 UTC）で sweep します
- 非目標: フォルダ単位のゴミ箱・復元 / ゴミ箱内での編集・プレビュー / バージョン履歴・差分 UI

## Tags

- サイドバーに 3 つ目の「タグ」タブがあり、全タグの一覧と作成・改名・削除ができます
- タグの行をクリックすると複数選択でき、選択したタグの **いずれか** に当てはまるノートだけが **OR 結合** で残ります
- 絞り込み中は `file` タブのリスト領域がタグフィルタ結果に置き換わり、上部に「N tagged notes」と解除ボタン（`aria-label="Clear tag filter"`）のバーが出ます
- ノートエディタにはそのノートに付与されたタグのチップ行があり、チップの × で解除、隣りの選択欄（`Add tag…`）と追加ボタンで割り当てできます
- タグ名の比較は大文字小文字を区別しないため、既存タグの名前への改名（例: `work` → `Work`）は拒否され、名前は変わりません
- 非目標: タグの入れ子・階層表現、タグの色分け（テーマトークンの増設）、タグと全文検索の組み合わせ

## Sync & Auth (Turso + Better Auth)

ローカル SQLite がソース・オブ・トゥルースです。`apps/backend/`（Cloudflare Workers + Hono + Turso）を認証・同期サーバーとして使い、ノート / フォルダ / 設定 / タグを Turso ミラーへ自動同期します。サーバーは **drizzle-orm** で Turso にアクセスします。

- **認証**: Better Auth（メールアドレス + パスワードのみ / OAuth なし）。ログインはヘッダー右端のアカウントメニューから開くアプリ内フォームで行います（任意ログイン: ログインしなくてもローカル利用は可能）。新規登録（サインアップ）は無効で、アカウントは管理者が作成・パスワード再発行します（`pnpm create-user` / `pnpm reset-password`、下記参照）。セッションは OS の暗号化ストレージ（safeStorage）に永続化されます
- **同期プロトコル**: サーバーは `changes` テーブルに seq を採番して変更ログを保持。pull（`since` カーソル）、push は更新日時（`updated_at`）による LWW で、サーバーが新しい場合は rejected として返しクライアントがサーバー版を上書き適用します（マージ UI はありません）
- **トリガー**: ローカル変更は 2.5 秒 debounce で push、起動時・ウィンドウフォーカス時・ログイン時に pull（30 秒 throttle）。オフライン時は exponential backoff（最大 60 秒）で再試行します
- **設定の同期**: アカウントに紐づく設定行も同期されます（theme / keymap / font / plugin）。別端末の変更が当てられた場合、UI が即時反映されます
- **同期エンティティ**: `note` / `folder` / `settings` / `tag` / `note_tag` の 5 種。タグとノートの関連付けは `tag` と `note_tag` の独立した 2 エンティティとして push / pull されます
- **完全削除の同期**: purge した行は purged 状態のまま push され、サーバーは `purged` ledger に記録して受領します。他端末は pull で purged 行を受け取りローカルから物理削除します。サーバーは retention 経過後に物理削除し、その後も ledger を残して古い端末からの再 push（復活）を拒否します。purged 行同士の再 push は `purged_at` が単調（同じか以後の時刻）な場合のみ受領されるため、purge 時刻が後退しません
- **pull の取りこぼし対策**: サーバーの pull 窓（LIMIT 1000）を超えるバックログは、クライアントが窓が満杯の間 `since` を進めて再取得するループで全量適用します
- **タグの反映**: 別端末のタグ変更・関連付け変更も通常の pull 経路で届き、`sync:tags-changed` で通知されてタグ一覧・エディタのチップ・選択中のフィルタ結果が更新されます
- **デプロイ順序**: サーバーに依存するため **Worker を先にデプロイ** してからクライアントをリリースしてください。クライアントを先にすると、旧 Worker は知らないエンティティ（`tag` / `note_tag`）の行を黙って捨てます。現在はサーバーが未知エンティティを `UnknownEntityError`（HTTP 400）で明示的に拒否するため、クライアント側は outbox を保ったまま失敗し、リトライで取りこぼしません

### バックエンドの起動（開発時）

```bash
cd apps/backend
cp .dev.vars.example .dev.vars        # TURSO_URL / TURSO_AUTH_TOKEN / BETTER_AUTH_SECRET を設定
pnpm exec wrangler dev                # 既定では http://localhost:8787
```

- アプリ側は既定で `http://localhost:8787` を参照します。本番は `NOTE_APP_AUTH_URL` 環境変数でデプロイ先 URL を指定してください
- 初回アクセス時に better-auth テーブル + 同期テーブルを冪等に作成します（`ensureSchema`）。テーブル定義は `apps/backend/src/schema.ts` の DDL と `apps/backend/src/db/schema.ts` の drizzle 定義の 2 箇所にあり、`apps/backend/src/db/schema.drift.test.ts` が両者の食い違いを検出します（どちらか一方を変えるときはこのテストも併せて更新してください）

### アカウントの作成（管理者運用）

サインアップは無効のため、ログイン用アカウントを Turso に直接作成します（パスワードは対話入力）。

```bash
cd apps/backend
pnpm create-user you@example.com "Your Name"
```

パスワードを紛失した場合は管理者が再発行します（既存セッションは失効）。

```bash
cd apps/backend
pnpm reset-password you@example.com
```

### 実機 E2E（未実施）

Turso の接続情報が用意され次第、以下を実施する必要があります。

- Email+Password ログイン → セッション永続化（アプリ再起動後もログイン状態）
- 2 端末間の push / pull 収束（更新日時 LWW・ソフトデリート・完全削除（purge）/ 復元・設定同期）

> **2026-09-24 追記**: バックエンド側のサインイン E2E は実 Turso に対して確認済み（`scripts/create-user.ts` 相当の挿入 → 正しいパスワードで `POST /api/auth/sign-in/email` が 200 / 誤パスワードは 401）。アプリ UI からのログインと再起動後のセッション永続化は引き続き未実施です。

## Development commands

- **Install**: `pnpm install`
- **Dev (all)**: `pnpm run dev` (Turbo; desktop + backend)
- **Dev (filter)**: `pnpm --filter @note-app/desktop dev` / `pnpm --filter @note-app/backend dev`
- **Build**: `pnpm run build`
- **Format**: `pnpm run format`
- **Format:Check**: `pnpm run format:check`
- **Lint**: `pnpm run lint`
- **Typecheck**: `pnpm run typecheck`
- **Test**: `pnpm run test`

`pnpm run test` は vitest の `unit` / `backend` プロジェクトのみを実行します。Playwright ブラウザを要する `storybook` プロジェクトは意図的に除外しています（Storybook は `pnpm run storybook` で手動確認）。

## Development loop

Repository changes start as a plan under `docs/plans/active/`, then pass through
review and quality gates before a PR is opened.

1. `plan` - write the plan and create a clean task worktree
2. `work` - implement the plan in slices
3. `self-review` - review your own diff and fix what you find
4. `verify` - check acceptance criteria and static analysis
5. `test` - run the test suites and record the results
6. `sync-docs` - push behavior changes into the docs
7. `cross-review` - second opinion from another model
8. `pr` - open the pull request

`scripts/check-pipeline-sync.sh` verifies that README, AGENTS.md, the skills and the
rules all still describe this loop.

## Architecture

pnpm + Turbo monorepo (`apps/*`, `packages/*`).

- `apps/desktop/src/main/` — Electron メインプロセス（SQLite repositories、IPC ハンドラ、Markdown import/export、同期エンジン `sync/`）
- `apps/desktop/src/preload/` — `window.api` ブリッジ（IPC サーフェス + 型）
- `apps/desktop/src/renderer/` — React UI（NoteSidebar / MarkdownEditor / DailyCalendar / TagList / TrashList / SettingsModal / AccountMenu / AuthModal）
- `apps/backend/` — Cloudflare Workers 同期 API + 認証（Better Auth Email+Password + Hono + Turso）
- `packages/sync-contract/` — desktop ↔ backend 共有の同期ワイヤ型（`@note-app/sync-contract`）
- `packages/keymap/` — キーマップ純関数（`@note-app/keymap`）
