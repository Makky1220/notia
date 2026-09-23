# SQLite ローカル保存 + Turso 同期 + OAuth ログイン

- Status: Approved
- Owner: OpenCode
- Date: 2026-09-23
- Related request: SQLiteを使ってローカルにノートを保存してTursoを使って同期する機能を作りたい。配布のためアカウントログインも欲しい (spec decided via decision-tree Q&A in session; migrated from `/Users/masaki/.opencode/plan/2026-09-23-sqlite-turso-sync.md`)
- Related issue: N/A
- Type: feat
- Branch: feat/sqlite-turso-sync

## Objective

現状「vault 内 .md ファイル直書き + Git 連携」の保存方式を、「ローカル SQLite プライマリ (node:sqlite) + Turso クラウド同期」に刷新する。
認証は Better Auth (Cloudflare Workers) + 公式 `@better-auth/electron` による **Google / GitHub OAuth のみ**。
配布（署名・自動更新）はスコープ外（2026-09 時点。electron-builder 設定は現状維持）。

## Scope

- **M0 スパイク**: Worker→Turso 接続方式の検証（`@libsql/kysely-libsql`(Hrana/WS) 第一候補 / `@libsql/client/web`(HTTP) フォールバック）+ `@better-auth/electron` の最小 E2E（OAuth ログイン→ディープリンク復帰）
- **M1 ローカル化**: node:sqlite の DB 層（notes/folders/settings + FTS5）、IPC ハンドラ置換、renderer の vault 廃止・サイドバー DB 化・FTS5 検索・保存フロー変更、.md 手動インポート/エクスポート、daily ノートの DB 内化、GitPanel/DiffView/simple-git 削除、theme/keymap の DB 永続化
- **M2 同期+認証**: `backend/` ワークスペース（Cloudflare Workers + Hono + Better Auth(electron plugin) + 同期 API + sign-in ページ + Turso スキーマ/マイグレーション）、Electron 側 auth クライアント（setupMain/setupRenderer/protocols）、同期エンジン（dirty 追跡 / debounce push / pull / ノート単位 LWW / ソフトデリート / ステータス配信）、設定同期、AccountMenu/同期ステータス UI、環境変数管理手順

## Non-goals

- 配布（コード署名 / notarization / auto-update）
- E2EE、競合マージ UI、リビジョンベクタ
- メール系（メール確認・パスワードリセット — OAuth のみなので原則不要）
- モバイル / Web 版、per-user Turso DB、マルチリージョン
- 既存 vault からの自動移行（手動インポートのみ）

## Assumptions

- Electron 43 = Node 24.18 であり、`node:sqlite`（+ FTS5）が main プロセスで利用可能（実機検証済み）
- `@better-auth/electron` 公式パッケージが提供するシステムブラウザ OAuth + カスタム scheme `com.note-app.app://` ディープリンク復帰フローを使用
- 共有 Turso DB を user_id でスコープ（per-user DB は将来の拡張）
- 開発は workers.dev、本番で独自ドメインに移行
- Turso トークン・OAuth client_id/secret はサーバー（Worker）の環境変数/秘密情報のみで保持し、クライアントに露出しない

## Affected areas

- `src/main/`（index.ts IPC、settings.ts、note-search.ts 削除、新規 `src/main/db/`・`src/main/sync/`・`src/main/auth/`）
- `src/preload/`（IPC API 表面）
- `src/renderer/src/`（App.tsx、NoteSidebar、SettingsModal、新規 AccountMenu、git/ 削除）
- `electron.vite.config.ts`（preload バンドル設定）、`electron-builder.yml`（M2 で protocols 追加）
- `package.json`（simple-git 削除、better-auth 系追加、`backend/` ワークスペース）
- 新規 `backend/`（Cloudflare Workers）

## Design decisions

| 決定         | 選択                                                              | 理由                                                                       |
| ------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 保存方式     | SQLite プライマリ                                                 | 同期が単純。.md はインポート/エクスポートとして扱う                        |
| 既存 vault   | 自動移行なし + 手動インポートを v1 に含める                       | 旧ユーザー救済しつつ自動移行のリスクを回避                                 |
| 同期方式     | 自動同期 + ノート単位 LWW（updated_at 勝ち）                      | 実装が安定。マージ UI なし                                                 |
| 認証         | Better Auth + `@better-auth/electron`、OAuth (Google/GitHub) のみ | 公式 Electron 統合でディープリンク+PKCE+手動コードフォールバックを標準装備 |
| 接続経路     | 同期 API (Worker) 経由、サーバーのみ Turso トークン保持           | トークン漏洩リスク回避                                                     |
| 検索         | FTS5 全文検索                                                     | SQLite プライマリに自然。node:sqlite で動作検証済み                        |
| ログイン     | 任意（同期時のみ必須）                                            | エントリーバリア低減                                                       |
| 同期スコープ | ノート+フォルダ+設定（theme/keymap）                              | ユーザー要望                                                               |
| リリース分割 | M0 → M1 → M2                                                      | 各段でレビュー容易                                                         |

## Acceptance criteria

- [x] M1: ノート・フォルダがローカル SQLite のみで動作（vault 選択不要）。FTS5 で本文・タイトル全文検索できる
- [x] M1: .md フォルダを手動インポートでき、ノートを Markdown フォルダへエクスポートできる
- [x] M1: GitPanel/DiffView/simple-git が削除されており、lint/typecheck/テストが通る
- [ ] M2: Google/GitHub でログインでき、セッションが永続化される（未ログインでもローカル利用可能） — 実装済み（better-auth/electron + カスタム scheme）。実機 OAuth E2E は認証情報提供待ち
- [ ] M2: 2 クライアント間でノート・フォルダ・設定が自動同期され、同時編集は updated_at が新しい方が勝つ（LWW） — 実装済み（outbox / debounce push / pull / LWW / 設定同期）。収束は契約テストで検証済み、2 端末実機 E2E は Turso 接続情報提供待ち
- [ ] M2: 削除がトンボーン伝搬され、オフライン→オンライン復帰時にキューが同期される — tombstone 伝搬・LWW は契約テスト済み。オフライン復帰の実機 E2E は接続情報提供待ち
- [x] M2: 同期 API が全クエリを user_id でスコープ（契約テストで他ユーザー分離を検証） — `backend/src/sync.db.test.ts`（in-memory libsql 実 SQL）6 件 + upsert のクロスユーザー防止ガード

## Implementation outline

1. **M0 スパイク**: backend/ の最小構成 + 接続 PoC + 結果メモを `docs/reports/` に残す
2. **M1 ローカル化**: `src/main/db/*` → IPC 置換 + preload 型更新 → renderer 刷新 → インポート/エクスポート + daily → Git 削除 + 設定 DB 化 → テスト/ドキュメント更新
3. **M2 同期+認証**: backend/ 一式 → Electron auth 統合 → sync engine → 設定同期 → テスト/ドキュメント更新

## Verify plan

- Static analysis checks: `pnpm run lint` / `pnpm run format:check` / `pnpm run typecheck`（= `pnpm run build` 前半）／ `./scripts/run-verify.sh`
- Spec compliance criteria to confirm: 上記 Acceptance criteria を各スライス終了時に確認
- Documentation drift to check: `docs/`・AGENTS.md のコマンド・構成記述
- Evidence to capture: 各スライスのコミット、検証コマンド出力、スパイク結果メモ

## Test plan

- Unit tests: `src/main/db/repositories`（:memory: SQLite）、sync engine（2 インスタンス対戦、時計ずれ注入、LWW、tombstone、FTS クエリ）
- Integration tests: backend 同期 API（miniflare + Turso、user_id 分離、LWW、since インクリメント）
- Regression tests: Playwright スモーク（起動→ノート CRUD→検索→インポート→再起動で永続）、M2 でログイン→同期→別クライアント反映
- Edge cases: オフライン→復帰、空ノート、サブフォルダ、深いフォルダツリー、日本語検索
- Evidence to capture: `docs/reports/` に各検証レポート

## Risks and mitigations

| リスク                                            | 対策                                                                                    |
| ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Worker で kysely-libsql (Hrana/WS) が動かない     | M0 で先に検証。HTTP クライアント + カスタム adapter に切替可能                          |
| `@better-auth/electron` が preload sandbox と衝突 | 公式 electron-vite 設定（externalizeDeps.exclude）適用。必要なら sandbox 無効化を局所化 |
| OAuth ディープリンクが Linux 等で不安定           | 公式の手動コード入力フォールバックを UI に実装                                          |
| クライアント/サーバー時刻ずれで LWW 逆転          | 許容差で緩和。深刻な逆転は v1 後半の rev ベクタで解決                                   |
| 共有 DB で他ユーザーの行が見える不具合            | 全クエリを user_id バインド + backend 契約テストで分離検証                              |
| node:sqlite が Electron 環境で制限                | main プロセス内利用のみ。必要なら better-sqlite3 へ移行（native rebuild 設定追加）      |

## Rollout or rollback notes

- M1 は単独マージ可能。ロールバックは該当コミットを revert（保存方式が .md → DB に変わるため、旧 .md は残っている限り手動インポートで復元可能）
- M2 はバックエンド依存のため、Worker デプロイ → Electron クライアントの順で有効化。クライアント同期を無効化すればローカル利用は継続可能

## Open questions

- workers.dev の Better Auth callback がプロトコル scheme と整合するかの確認（M0 で検証）
- daily ノートは「daily/<YYYY-MM-DD>」フォルダとして DB 内に再現（従来の vault と同じ形状）

## Progress checklist

- [x] Plan reviewed（承認済み）
- [x] Branch created（feat/sqlite-turso-sync）
- [x] Implementation started（M0/M1/M2 実装完了 2026-09-23）
- [x] Review artifact created（M2 実装中の diff はインライン自己レビュー、実データ E2E は認証情報提供待ち）
- [x] Verification artifact created（`docs/reports/verify-test-2026-09-23-m2-sync-auth.md`）
- [x] Test artifact created（単体/契約テスト 88 件グリーン。実機 E2E レポートのみ認証情報提供待ち）
- [x] PR created（https://github.com/Makky1220/note-app-desktop/pull/13）
