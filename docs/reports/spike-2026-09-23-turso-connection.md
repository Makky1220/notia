# M0 Spike: Worker → Turso 接続 + Better Auth Electron 構成

- Date: 2026-09-23
- Plan: `docs/plans/active/2026-09-23-sqlite-turso-sync.md` (M0)
- Verdict: **実装方式確定（kysely-libsql + @libsql/client/web）／実機検証は Turso 認証情報投入時に実施**

## 検証内容

### 1. Worker → Turso 接続方式

候補と調査結果:

| 候補                                                      | 方式                                                    | Workers での動作                        | 結論                                   |
| --------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------- | -------------------------------------- |
| `@libsql/kysely-libsql` (Hrana/WS)                        | `LibsqlDialect` が自前で `@libsql/client` (Node) を生成 | Node API 依存で非推奨                   | dialect に **client を外挿**すれば解決 |
| `@libsql/kysely-libsql` + **`@libsql/client/web` を外挿** | 同上（client 差し替え）                                 | ✅                                      | **採用**                               |
| `@libsql/client/web` (HTTP) 直叩き                        | REST + 定期ポーリング                                   | ✅（Cloudflare 公式ドキュメントで明記） | フォールバック                         |

根拠（`kysely-libsql@0.5.0` の `src/index.ts` を確認）:

- `LibsqlDialect.createDriver()` は `client` オプションが渡されればそれをそのまま使用（`closeClient: false`）
- `LibsqlConnection.executeQuery()` が呼ぶのは `client.execute({ sql, args })` と `client.transaction()`/`commit()`/`rollback()`
- `@libsql/client/web` は上記メソッドを全て実装（HTTP 経由）→ **Workers 上で kysely-libsql が動作する**
- 型は `@libsql/client` (main) の `Client` を期待するが構造的に互換（キャストで運用）

### 2. Better Auth の DB 接続

- better-auth は Kysely 方言（`@libsql/kysely-libsql` が公式ドキュメントの dialect 一覧に記載）を `database` に渡せる（公式 "Other relational databases" ページ）
- → Kysely(`LibsqlDialect({ client })`) を `betterAuth({ database })` に渡す構成を採用
- migration は `auth` CLI に依存せず、**Worker 起動時 `ensureSchema()` による冪等 DDL**（better-auth core テーブル + 同期テーブル）を実装（クレデンシャル不要・自動で初期化）

### 3. @better-auth/electron 構成

- サーバ側: `plugins: [electron()]` + `trustedOrigins: ["com.note-app.app:/"]`（公式ガイド準拠）
- サーバ側 OAuth は `social: { google, github }`（Email+Password は無効化＝初期状態）
- クライアント側 (Electron main): `electronClient({ signInURL, protocol: { scheme: "com.note-app.app" }, storage })`
- ブラウザ側 (sign-in ページ): `electronProxyClient({ protocol })` + `ensureElectronRedirect()` + PKCE/state 保持
- preload sandbox 対策: `electron.vite.config.ts` の `preload.build.externalizeDeps.exclude` に `@better-auth/electron` を指定（公式 electron-vite 例）

## 未実施（外部前提）事項

- Turso DB + `TURSO_URL`/`TURSO_AUTH_TOKEN` が本環境に無いため、**実接続の E2E（OAuth ログイン→ディープリンク復帰）はユーザーの Turso アカウント投入後に実施**
- workers.dev の Better Auth callback と protocol scheme の整合確認も同様に実機時
- ローカル代替検証（`turso dev` / miniflare）も認証情報入手後に実施可能

## テストへの波及

- backend の **LWW マージ判定関数は pure 関数** として分離し、ユニットテスト対象とする（実 DB 不要）
- 同期 API の user_id 分離・LWW・since インクリメントの **契約テストは Turso 実接続が必要** のため、M0 完了（＝認証情報投入）後に実施する旨をテストレポートに明記
