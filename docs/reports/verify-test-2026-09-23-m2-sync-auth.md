# M2 Verify / Test Report — SQLite + Turso 同期 + OAuth（2026-09-23）

対象: `feat/sqlite-turso-sync`（M2 一式: backend / Electron auth / sync engine / 設定同期 / UI）
状態: 実装完了・静的検証グリーン / 実機 E2E は認証情報提供待ち（下記「未検証」参照）

## 検証済み（コマンド + 結果）

| チェック | コマンド | 結果 |
| --- | --- | --- |
| main typecheck | `pnpm exec tsc --noEmit -p tsconfig.node.json --composite false` | OK |
| renderer typecheck | `pnpm exec tsc --noEmit -p tsconfig.web.json --composite false` | OK |
| backend typecheck | `pnpm exec tsc --noEmit -p backend/tsconfig.json` | OK |
| backend web typecheck | `pnpm exec tsc --noEmit -p backend/tsconfig.web.json` | OK |
| lint | `pnpm exec oxlint .` | 0 warnings / 0 errors |
| format | `pnpm run format:check` | OK |
| unit + backend テスト | `pnpm vitest run --project unit --project backend` | **88 tests / 8 files グリーン** |
| electron-vite build | `pnpm run build` | main / preload / renderer ✓ |
| Worker dry-run デプロイ | `wrangler deploy --dry-run`（M2.1 時点） | OK |

## テスト内訳

- **unit（client）** — repositories（FTS/CRUD/import-export 含む）、keymap、markdown-commands、`sync-store`（outbox / rowSnapshot / applyRemoteRow / pull 側 LWW ガード / sync_meta）
- **backend 契約テスト** — `sync.db.test.ts`: **in-memory libsql で実 SQL を実行**し、user_id 分離（pull・settings・クロスユーザー id 拒否で内容非公開）、LWW accept/reject、tombstone 伝搬、since カーソルの増分性を検証（6 件）+ `lwwOursWins` 純関数 5 件

## 設計上の追加セーフガード（テストで検証済み）

- upsert の `ON CONFLICT` に `WHERE <table>.user_id = excluded.user_id` を追加し、クロスユーザーでの行乗っ取りを防止
- push 側で「他ユーザー所有の id」を検出した場合は変更ログも push 成功も記録せずスキップ（他ユーザーのデータを返さない）
- クライアント pull 適用は outbox に積まず直接 SQL（echo 防止）。ローカルより古い行は `shouldApplyRemoteRow` で適用しない（pull 側も LWW）

## 未検証（実機 E2E — 認証情報提供待ち）

- [ ] Google / GitHub OAuth → システムブラウザ → `com.note-app.app://` ディープリンク復帰 → セッション永続化
- [ ] 2 端末間の push / pull 収束（実 Turso DB）
- [ ] オフライン→オンライン復帰での outbox キューフラッシュ / backoff 再試行（実ネットワーク遮断）

上記に必要な環境変数: `TURSO_URL` / `TURSO_AUTH_TOKEN` / `BETTER_AUTH_SECRET` / Google・GitHub OAuth `client_id` / `client_secret`（Worker 側 `.dev.vars`、アプリ側は `NOTE_APP_AUTH_URL`）。提供され次第、本レポートを更新して残項目を実施する。

## 既知の範囲

- クライアント同期エンジンの「2 インスタンス対戦」テストは未実装（サーバー契約テスト + sync-store 単体で LWW 収束は検証。エンジン本体は Electron 結合のため割愛）
- 同期対象に設定（theme/keymap/font/plugin）を含む。他端末の変更は pull 適用時にエコーバックせず UI 即時反映