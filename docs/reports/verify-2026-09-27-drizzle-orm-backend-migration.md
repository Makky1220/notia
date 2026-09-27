# Verify report: backend Kysely → drizzle-orm 移行

- Date: 2026-09-27
- Plan: `docs/plans/active/2026-09-27-drizzle-orm-backend-migration.md`
- Verifier: main session（`verifier` サブエージェントは本ハーネスに存在しないためインライン実行）
- Scope: `git diff 6a1669f..b546142`。受け入れ基準 9 項目の判定、静的解析、ドキュメント drift。
  テストの網羅評価と diff の品質評価はそれぞれ `/test` / `/self-review` の担当。
- Evidence: `docs/evidence/verify-2026-09-27-drizzle-ac-checks.log`、`docs/evidence/verify-2026-09-27-065411.log`

## Spec compliance

| Acceptance criterion                                                                                                                                               | Status  | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1 `kysely` / `@libsql/kysely-libsql` が `backend/package.json` から消え、`backend/src` からも `kysely` / `Kysely` / `LibsqlDialect` の参照がゼロになる           | **met** | `grep -c kysely backend/package.json` → `0`。`grep -rn 'kysely\|Kysely\|LibsqlDialect' backend/src --include='*.ts' \| grep -v test` → 出力なし。`grep -n kysely package.json` → 出力なし。残る `Kysely` は `auth.test.ts` / `sync.db.test.ts` の**コメント内の履歴記述のみ**（意図的）。注: `node_modules/.pnpm/kysely@0.29.6` は `@better-auth/core@1.7.5` の required peer 経由で残るが、これは直接依存ではなくソースにも現れない。→ `docs/tech-debt/2026-09-27-backend-schema-types.md` に記載                                                                                                                                                   |
| AC2 `backend/src` に生 SQL 文字列が残らない（`account-admin.ts` の batch と `schema.ts` の DDL は例外として明示的に許容）                                          | **met** | 残る 4 件はすべて許容範囲。`schema.ts:21,30` = `REFERENCES ... ON DELETE CASCADE`（DDL 内）、`account-admin.ts:38,41` = 許容された `client.batch(..., 'write')`。`sync.ts` の生 SQL は 0 件                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| AC3 `pnpm run test`（unit + backend）が green。`auth.test.ts` の `signInEmail` ラウンドトリップが引き続き通る                                                      | **met** | `docs/evidence/verify-2026-09-27-065353.log` に `All verifiers passed`。backend 単体でも `Test Files 4 passed / Tests 63 passed`。`auth.test.ts` は実 `libsql` の in-memory DB に対して `ensureSchema` → `createAuth` → `signInEmail` を実行（`auth.test.ts:33,60,72,99,113,122`）。drizzle 版でも同じ往復が成立することを実測済み                                                                                                                                                                                                                                                                                                                   |
| AC4 `pnpm run typecheck` / `pnpm run lint` / `pnpm run format:check` がすべて通る                                                                                  | **met** | `run-static-verify.sh` → `oxlint`: `Found 0 warnings and 0 errors`（129 files）、`tsc --noEmit`: 出力なし。`pnpm run format:check` → `All matched files use the correct format`（301 files）                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| AC5 `schema.drift.test.ts` が `ensureSchema()` 実行後の実 DB を反映し、drizzle スキーマと手書き DDL の乖離を検出できる（意図的に DDL を壊すとテストが red になる） | **met** | 42 ケース green。**5 通りの意図的な破壊で全て red になることを再実測**（ログ末尾）: (1) DDL の `emailVerified` → `email_verified` で `user > カラム名・型・NOT NULL が一致する` が red、(2) `user.name` の `NOT NULL` 解除で同ケースが red、(3) `idx_changes_user_seq` の index 削除で `インデックス宣言が DDL と一致する` が red、(4) `settings` の複合 PK → 単一 PK で `settings > 主キー（単一・複合とも）が一致する` が red、(5) `user.image` 列削除で `user > カラム名・型・NOT NULL が一致する` が red。復元後は 42 件 green                                                                                                                   |
| AC6 Turso の既存スキーマが変化しない。データ移行が不要であることを説明可能なこと                                                                                   | **met** | DDL（`schema.ts`）と drizzle 定義（`db/schema.ts`）のカラム名トークンを `diff` して `IDENTICAL: no column name drift`。`git diff 6a1669f..HEAD -- backend/src/schema.ts` は `Database` interface の削除とコメント 2 箇所の改稿のみ、DDL 本体は無変更。理由: better-auth の Drizzle アダプタは `table[フィールド名]` で引くため、**drizzle のプロパティ名**を better-auth のフィールド名と一致させている（`db/schema.ts` で認証 4 表を camelCase 宣言）。実測で `emailVerified` のプロパティ名のみ snake_case 化すると `BetterAuthError: Drizzle schema mismatch` になり、列名が変わらなくても失敗する = プロパティ名が契約であることが確認できている |
| AC7 `changes.payload` の wire 形式が不変（`JSON.stringify` した snake_case 行）であり、`src/main/sync/` 側の変更が不要であることを確認済みであること               | **met** | `git diff --name-only 6a1669f..HEAD -- src/` → **出力なし**（クライアント同期層は無変更）。`sync.db.test.ts` に wire 形式の契約テストを追加（14 ケース green）。`rowColumns` が `user_id` を漏らすよう意図的に壊すと **1 件 red** になることを実測、復元後は 14 件 green                                                                                                                                                                                                                                                                                                                                                                             |
| AC8 `account-admin.ts` の atomicity が維持されている（stored procedure 呼び出しが 1 回のトランザクションで実行される）                                             | **met** | `account-admin.ts:35-44` の `client.batch([...], 'write')` を**そのまま維持**（drizzle へ機械置換していない）。関数 JSDoc に「逐次クエリへ置換すると atomicity を黙って失うため」と理由を明記した。`auth.test.ts` の 2 件目が `resetPasswordForUser` → 新パスワードで `signInEmail` が通ることを確認                                                                                                                                                                                                                                                                                                                                                 |
| AC9 `pnpm --filter @note-app/backend typecheck`（tsconfig 2 本）が通る                                                                                             | **met** | `tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.scripts.json` → 出力なし（exit 0）。`backend/src/*.test.ts` をカバーするのは root の `typecheck` ではなく backend の tsconfig なので、両方を実行した                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Static analysis

| Command                                            | Result            | Notes                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh`                   | **pass** (exit 0) | scope: changed → language pack: typescript。project roots: `backend` と `.` の 2 つ。`All verifiers passed.`                                                                                                                                                                                                      |
| `oxlint`                                           | **pass**          | `Found 0 warnings and 0 errors` / 129 files / 103 rules                                                                                                                                                                                                                                                           |
| `tsc --noEmit`（root `tsconfig.json`）             | **pass**          | エラー出力なし                                                                                                                                                                                                                                                                                                    |
| `tsc --noEmit -p tsconfig.json`（backend）         | **pass**          | エラー出力なし。`backend/src/db/*.ts` と `*.test.ts` をカバー                                                                                                                                                                                                                                                     |
| `tsc --noEmit -p tsconfig.scripts.json`（backend） | **pass**          | `backend/scripts/create-user.ts` / `reset-password.ts` をカバー。両スクリプトは Kysely に触れておらず差分ゼロのため緑のまま                                                                                                                                                                                       |
| `pnpm run format:check`                            | **pass**          | 301 files                                                                                                                                                                                                                                                                                                         |
| `wrangler deploy --dry-run`                        | **pass**          | `backend/wrangler.toml` は無変更。compatibility warning なしで bundle が通る。バンドル内の `Buffer.from` は `drizzle-orm/sqlite-core/columns/blob.js` の blob / bigint カラム実装のみで、当スキーマは該当カラムを持たず、read 側も `typeof Buffer !== "undefined"` でガードされている。**`nodejs_compat` は不要** |
| `./scripts/run-verify.sh`（test 込み）             | **pass** (exit 0) | `All verifiers passed.`（`docs/evidence/verify-2026-09-27-065353.log`）                                                                                                                                                                                                                                           |

## Documentation drift

| Doc / contract                                                               | In sync?                             | Notes                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `README.md:25`（backend の技術スタックの説明）                               | **yes**                              | 「サーバーは **drizzle-orm** で Turso にアクセスします」を追加                                                                                                                                                                                                                                                                                   |
| `README.md:44`（`ensureSchema` 説明）                                        | **yes**                              | DDL と drizzle 定義の二重管理と `schema.drift.test.ts` の役割を追記                                                                                                                                                                                                                                                                              |
| `docs/architecture/data-model.md:46`（マイグレーション方針）                 | **yes**                              | 「クエリは Kysely ではなく **drizzle-orm**」「drift テストが乖離を検出」を追記。drizzle-kit の生成マイグレーションを使わない判断も明記                                                                                                                                                                                                           |
| `docs/reports/spike-2026-09-23-turso-connection.md:5,7`                      | **yes**                              | Verdict 行は当時の記録として**書き換えず**、直後に「Kysely は drizzle-orm に置き換え済み」の追記を 1 ブロック追加。本文の `@libsql/kysely-libsql` 調査記録は spike 当時の事実なので保存                                                                                                                                                          |
| `docs/reports/verify-test-2026-09-23-m2-sync-auth.md:43,48`                  | **yes**                              | Kysely 時代の DB アダプタ形状の修正記録は履歴として正しい。末尾に「DB アダプタは drizzle に変わった」旨の追記を追加し、`auth.test.ts` の回帰テストが同じ形で残っていることを明記                                                                                                                                                                 |
| `docs/plans/archive/2026-09-23-sqlite-turso-sync.md:19,102`                  | **yes (意図的に未変更)**             | アーカイブ済みプランは時点記録。`kysely-libsql` を第一候補として挙げたことは当時の事実で、`docs/reports/spike-2026-09-23-turso-connection.md` と併せて読めば現在の drizzle 化に到達する。改稿すると履歴として壊れる                                                                                                                              |
| `docs/plans/archive/2026-09-26-note-tags.md`（`backend/src/schema.ts` 参照） | **yes**                              | 参照先のファイルは存続し、内容は無関係（ローカル側スキーマの記述）                                                                                                                                                                                                                                                                               |
| `docs/tech-debt/`（インデックス）                                            | **yes**                              | `README.md` は存在せず、各ファイルは独立した単票。本次 `2026-09-27-backend-schema-types.md` を新規作成し、既存の 3 ファイルと同じ形式に揃えた                                                                                                                                                                                                    |
| `AGENTS.md`（commit 許可 type と commit-msg guard の不一致）                 | **drift（`/sync-docs` で解消済み）** | `AGENTS.md` は `build` を許可 type に含むが `scripts/commit-msg-guard.sh:31-37` の許可 type（`feat fix refactor docs test chore perf ci wip`）に含まれない。`/sync-docs` で `AGENTS.md` の type 一覧を guard と一致させて解消した（`wip` を追加し、guard に無い `style` / `build` / `revert` を削除）。self-review レポートの follow-up 3 と対応 |
| 言語 / スタイルの関連ファイル                                                | **yes**                              | `AGENTS.md` / `CLAUDE.md` は Conventional Commits と開発コマンドのみ。ORM 名は持たないので本変更での更新は不要。ただし commit type の drift 解消のため `AGENTS.md` のみ `/sync-docs` で更新した                                                                                                                                                  |

## Observational checks

- ツリーがクリーンであること（意図的な破壊実験 11 回すべて復元済み）: `git status --porcelain` はプラン更新 1 件のみ
- 文字化けチェック: 変更した 6 ファイル + レポート 3 ファイルを `grep -c` で検査し、0 件

## Coverage gaps

1. **Turso 実接続の E2E 未実施** — `TURSO_URL` / `TURSO_AUTH_TOKEN` が本環境に無いため、実 Turso 上の
   読み書き・`changes` の AUTOINCREMENT 挙動・セッション失効は未確認。受け入れ基準 AC6 の
   「スキーマが変わらない」は**スキーマ定義レベル**での検証であり、既存データに対する実地確認は
   含まれない。既存 M2 レポート（`docs/reports/verify-test-2026-09-23-m2-sync-auth.md:47`）の
   未検証事項リストも Turso 認証情報待ちのまま
2. **`changes.payload` の accepted 経路は leak を検出できない** — payload はクライアント提供行の
   `JSON.stringify` なので、`rowColumns` が壊れていても accepted 経路では表面化しない。実体は
   DB 由来の `rejected` 経路で、テストはそこを別途 assert している（`user_id` を仕込む実験で red
   になることを確認済み）。テスト設計上の制約であり未検証ではないが、**カバレッジの穴として明記**
3. **storybook プロジェクトが 3 件 red** — 既知の技術的負債（`docs/tech-debt/2026-09-26-note-tags.md`）。
   CI は storybook を実行しないため本次の gate には影響しない。**base でも同じく 3 件 red** であることを
   事前確認済みで、本変更が新規に壊したものではない
4. **drizzle-orm 1.0.0-rc への将来アップグレード** — 今回 0.45.3 stable に留めた判断は妥当だが、
   RC 移行時の検証（本レビューで判明した「プロパティ名が better-auth との契約」という知識）が
   引き継がれる仕組みは無い。RC 移行は計画射程外
5. **drizzle-orm 内の未使用 export** — `settings.ownerOf()` は複合 PK 때문에構造的に `null` を返す
   だけであり、実行時には使われない。インターフェースの一貫性のためのダミー。**不要な事項ではない**ため
   記録のみ

## Verdict

- **pass**

- Verified:
  - 受け入れ基準 9 項目すべて met（証拠は上記表 + `docs/evidence/verify-2026-09-27-drizzle-ac-checks.log`）
  - `run-static-verify.sh` exit 0（oxlint / tsc × 3 プロジェクト）
  - `format:check` green（301 files）
  - `run-verify.sh`（typecheck + test 含む）exit 0
  - drift テストの負のテスト 5 通り（全て red を確認、復元後 green）
  - wire 形式テストの負のテスト 1 通り（red を確認、復元後 green）
  - ドキュメント drift 10 項目（9 項目 in sync、1 項目は本変更外の harness 不整合）
  - `wrangler deploy --dry-run` が compatibility warning なしで通過（`nodejs_compat` 不要）

- Partially verified:
  - なし（受け入れ基準はすべて met と判定）

- Not verified:
  - Turso 実接続での E2E（認証情報未投入。環境制約であり実装の欠陥ではない）
  - storybook プロジェクトの 3 件（既存の技術的負債。base でも同様）
  - drizzle-orm 1.0.0-rc での動作（今回スコープ外）
