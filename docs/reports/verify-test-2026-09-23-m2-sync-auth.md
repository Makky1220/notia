# M2 Verify / Test Report — SQLite + Turso 同期 + Email+Password 認証（2026-09-23）

対象: `feat/sqlite-turso-sync`（M2 一式: backend / Electron auth / sync engine / 設定同期 / UI）
状態: 実装完了・静的検証グリーン / 実機 E2E は Turso 接続情報提供待ち（下記「未検証」参照）

> **認証方式の変更（2026-09-23 追記）**: OAuth (Google/GitHub) → Email+Password に変更（ユーザー要望）。
> `socialProviders`・sign-in ページ (`backend/web`)・カスタムスキーム登録 (`protocols` / `setAsDefaultProtocolClient`)・
> `requestAuth` 使用箇所を削除し、アプリ内ログインモーダル + main プロセスでの `signIn.email` に一本化した。
> サインアップは `disableSignUp` で無効化（アカウントは `backend/scripts/create-user.ts` で管理者作成）。

## 検証済み（コマンド + 結果）

| チェック                  | コマンド                                                                            | 結果                            |
| ------------------------- | ----------------------------------------------------------------------------------- | ------------------------------- |
| main typecheck            | `pnpm exec tsc --noEmit -p tsconfig.node.json --composite false`                    | OK                              |
| renderer typecheck        | `pnpm exec tsc --noEmit -p tsconfig.web.json --composite false`                     | OK                              |
| backend typecheck         | `pnpm exec tsc --noEmit -p backend/tsconfig.json`                                   | OK                              |
| backend scripts typecheck | `pnpm exec tsc --noEmit -p backend/tsconfig.scripts.json`（create-user スクリプト） | OK                              |
| lint                      | `pnpm exec oxlint .`                                                                | 0 warnings / 0 errors           |
| format                    | `pnpm run format:check`                                                             | OK                              |
| unit + backend テスト     | `pnpm vitest run --project unit --project backend`                                  | **88 tests / 8 files グリーン** |
| electron-vite build       | `pnpm run build`                                                                    | main / preload / renderer ✓     |
| Worker dry-run デプロイ   | `wrangler deploy --dry-run`                                                         | OK                              |

## テスト内訳

- **unit（client）** — repositories（FTS/CRUD/import-export 含む）、keymap、markdown-commands、`sync-store`（outbox / rowSnapshot / applyRemoteRow / pull 側 LWW ガード / sync_meta）
- **backend 契約テスト** — `sync.db.test.ts`: **in-memory libsql で実 SQL を実行**し、user_id 分離（pull・settings・クロスユーザー id 拒否で内容非公開）、LWW accept/reject、tombstone 伝搬、since カーソルの増分性を検証（6 件）+ `lwwOursWins` 純関数 5 件

## 設計上の追加セーフガード（テストで検証済み）

- upsert の `ON CONFLICT` に `WHERE <table>.user_id = excluded.user_id` を追加し、クロスユーザーでの行乗っ取りを防止
- push 側で「他ユーザー所有の id」を検出した場合は変更ログも push 成功も記録せずスキップ（他ユーザーのデータを返さない）
- クライアント pull 適用は outbox に積まず直接 SQL（echo 防止）。ローカルより古い行は `shouldApplyRemoteRow` で適用しない（pull 側も LWW）

## Email+Password 化に伴う検証

- `@better-auth/electron` の fetch フックが**任意の** main プロセスからのリクエスト応答の `set-cookie` を暗号化ストレージへ永続化することを確認（`client.mjs` の `onSuccess` 実装を読解）
- そのため `authClient.signIn.email()`（app 内フォーム経由）でセッションが永続化される設計。`setupMain` は `bridges: true / scheme: false` で IPC ブリッジのみ有効化
- **起動順序の修正（2026-09-24）**: `setupMain` は `userImageProxy` の `protocol.registerSchemesAsPrivileged`（`user-image://`）を同期登録するため**app ready の前に**呼ぶ必要がある（公式ガイド明記）。当初 `app.whenReady()` 内で呼んでいたため `registerSchemesAsPrivileged should be called before app is ready` の未処理拒否が発生 → モジュール冒頭へ移動して解消。`electron .` 実起動で警告ゼロを確認
- サーバーは `emailAndPassword: { enabled: true, disableSignUp: true }`。`trustedOrigins: ['com.note-app.app:/']` は electron main からの `origin` ヘッダーに合わせ維持
- `scripts/create-user.ts` を実動検証: ローカル libsql（`file:` URL）で `ensureSchema` → user/account(`providerId='credential'`, `accountId=userId`) 挿入 → `verifyPassword` ラウンドトリップ OK（正パスワード true / 誤パスワード false）。入力経路 3 種（TTY 対話 / パイプ 2 行 / `USER_PASSWORD` 環境変数）すべて動作、重複メール・短いパスワードは exit 1 + 明示エラー
- **DB アダプタ形状の修正（2026-09-24）**: `betterAuth({ database: <素の Kysely インスタンス> })` は better-auth が認識できず（`createKyselyAdapter` の形状判定 `"db"/"dialect" in db` が全て false → `kysely: null`）、API 呼び出し時に `BetterAuthError: Failed to initialize database adapter` が発生（認証情報の有無と無関係）。`{ db, type: 'sqlite' }` 形式へ修正し、回帰テストとして `ensureSchema` → `createAuth` → `hashPassword` で作成したユーザーで `signInEmail` が成立するフルラウンドトリップを `backend/src/auth.test.ts` に追加（修正前は確実に `Failed to initialize database adapter` で失敗することを確認済み）
- **Sign in ボタンの修正（2026-09-24）**: ヘッダーの `<header>` は `WebkitAppRegion: 'drag'`（`titleBarStyle: 'hidden'` のフレームレスウィンドウ）のため、未ログイン時の Sign in ボタンのラッパーにも `no-drag` が必要（ログイン後メニューは指定済みだったが未ログイン分岐のみ漏れていた）。`AccountMenu` の未ログイン分岐に `WebkitAppRegion: 'no-drag'` を追加して解決
- パスワードリセット / メール確認は v1 対象外（ユーザー確認済み）

> **2026-09-27 追記: DB アダプタは drizzle に変わりました。**
> 上の「DB アダプタ形状の修正」が記録した `{ db, type: 'sqlite' }`（Kysely 用）は
> 2026-09-27 の時点で **`drizzleAdapter(db, { provider: 'sqlite', schema, camelCase: true })`**
> に置き換わっています。`backend/src/auth.test.ts` の `signInEmail` ラウンドトリップは
> そのまま残しており、drizzle 版でも同じ形が成立することを確認済みです。
> 壊した時の症状（`Failed to initialize database adapter`）が同じである点も変わりません。

## 未検証（実機 E2E — Turso 接続情報提供待ち）

- [ ] Email+Password ログイン（アプリ内フォーム → ヘッダーの Sign in）→ アプリ再起動後のセッション永続化
- [ ] 2 端末間の push / pull 収束（実 Turso DB）
- [ ] オフライン→オンライン復帰での outbox キューフラッシュ / backoff 再試行（実ネットワーク遮断）

> バックエンド側（`/api/auth/sign-in/email` × 実 Turso）は 2026-09-24 に確認済み（下記「既知の範囲」参照）。未検証はアプリ UI 〜 セッション永続化まで。

上記に必要な環境変数: `TURSO_URL` / `TURSO_AUTH_TOKEN` / `BETTER_AUTH_SECRET`（Worker 側 `.dev.vars`、アプリ側は `NOTE_APP_AUTH_URL`）。提供され次第、本レポートを更新して残項目を実施する。

## 既知の範囲

- クライアント同期エンジンの「2 インスタンス対戦」テストは未実装（サーバー契約テスト + sync-store 単体で LWW 収束は検証。エンジン本体は Electron 結合のため割愛）
- 同期対象に設定（theme/keymap/font/plugin）を含む。他端末の変更は pull 適用時にエコーバックせず UI 即時反映
- パスワードリセット・メール確認はアプリ側未実装（v1 対象外）。管理者向けの再発行 CLI `scripts/reset-password.ts`（`pnpm reset-password <email>`）を追加（2026-09-24）: 既存 user の credential password hash を更新し、既存セッションを失効させる。`create-user.ts` と共通のパスワード入力ヘルパーを `scripts/lib/password-input.ts` に抽出
- **実 Turso でのサインイン E2E 確認（2026-09-24）**: 投機ユーザーを実 Turso DB に作成し、稼働中の `wrangler dev` に対して `POST /api/auth/sign-in/email` を実行 → 正しいパスワードは **200（token 発行）**・誤パスワードは **401 `INVALID_EMAIL_OR_PASSWORD`**。`masaki.kanamori1220@gmail.com`（実在・credential 行あり）への 401 は「入力メール/パスワード不一致」が原因で、DB・Worker・hash 形式はすべて正常と確認
