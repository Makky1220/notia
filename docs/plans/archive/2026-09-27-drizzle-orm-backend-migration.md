# backend/ を Drizzle ORM へ移行（Kysely + 生 SQL → drizzle-orm）

- Status: Approved
- Owner: opencode (Big Pickle)
- Date: 2026-09-27
- Related request: 「drizzle-orm を追加したい」
- Related issue: N/A
- Type: refactor
- Branch: refactor/drizzle-orm-backend-migration

## Objective

Cloudflare Workers バックエンド (`backend/`) のデータアクセス層を、**Kysely + 手書き生 SQL** から
**drizzle-orm + better-auth 公式 Drizzle アダプタ** へ移行する。

主目的は **型安全性の獲得と生 SQL の解消**。**外部から観測可能な挙動（同期プロトコル・認証フロー・
DB スキーマ・クライアントとの wire 形式）は一切変えない。** Turso 側の既存データに対する
データ移行は行わない。

## 現在の 2 層 DB 構成

| 層                          | 場所           | ドライバ                                 | クエリ方式                                                     | スキーマ管理                                                 |
| --------------------------- | -------------- | ---------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------ |
| ローカル（source of truth） | `src/main/db/` | `node:sqlite` `DatabaseSync`（同期 API） | `repositories.ts` に生 SQL 32 箇所、`sync-store.ts` に 22 箇所 | 自作 `PRAGMA user_version`（v3）、FTS5 仮想テーブル + トリガ |
| サーバー（同期/認証）       | `backend/`     | `@libsql/client/web`（HTTP）→ Turso      | Kysely（**better-auth に渡すためだけ**）+ `sync.ts` の生 SQL   | 手書き DDL 配列 + 起動時 `ensureSchema()`                    |

**本 plan の対象はサーバー層のみ。** ローカル層 (`src/main/db/**`) は一切触らない。

## Scope

- `backend/package.json` に `drizzle-orm` / `@better-auth/drizzle-adapter` を追加し、`kysely` / `@libsql/kysely-libsql` を削除する
- 新規 `backend/src/db/schema.ts`（drizzle テーブル定義。auth 用 camelCase / 同期用 snake_case の 2 グループ）
- `backend/src/db.ts` を drizzle ハンドルへ置換し `kysely` と `run()` を廃止する
- `backend/src/sync.ts` の生 SQL 8 箇所を drizzle クエリビルダへ置換する
- `backend/src/auth.ts` を better-auth Drizzle アダプタへ差し替える
- `backend/src/index.ts` / `backend/src/account-admin.ts` を追随させる
- 既存テスト 2 本の書き換えと、DDL ドリフト検出テストの新規追加
- ドキュメントの追随（`data-model.md`、M0 スパイク報告への追記）

## Non-goals

- ローカル `node:sqlite` 層の Drizzle 化（`src/main/db/**` は不変）
- Turso のデータ移行・スキーマ変更（既存 camelCase テーブルをそのまま再利用するため不要）
- `drizzle-kit` / `drizzle.config.ts` の導入（生成マイグレーションを持たないため不要）
- 同期プロトコル（`changes` テーブル、`seq` カーソル、LWW、tombstone）の設計変更
- `account-admin.ts` の stored procedure 化・セキュリティ強化（今回は据置き）
- stale な `refactor/drizzle-turso-migration` ブランチ / worktree の後始末（今回無視。別途整理）

## Assumptions

- Turso に本番データが存在しても壊れない。スキーマは `CREATE TABLE IF NOT EXISTS` のままであるため
  コード差し替えのみで再起動できる
- `better-auth@1.7.5` に同梱の Drizzle アダプタがそのまま使える（バージョン bump 不要）
- `@libsql/client/web` の HTTP クライアントは `migrate()` を実装済みで、drizzle の `db.batch()` が動く
- better-auth のトランザクション既定は `false`（逐次実行）。HTTP 対話型トランザクションに依存しない
- ローカルクライアント（`src/main/sync/`）は本 plan の影響を受けない（wire 形式不変のため）

## Affected areas

- New: `backend/src/db/schema.ts`, `backend/src/db/schema.drift.test.ts`
- Changed: `backend/package.json`, `backend/src/db.ts`, `backend/src/sync.ts`, `backend/src/auth.ts`,
  `backend/src/index.ts`, `backend/src/account-admin.ts`, `backend/src/sync.db.test.ts`,
  `backend/src/auth.test.ts`, `backend/src/sync.test.ts`
- Docs: `docs/architecture/data-model.md`, `docs/reports/spike-2026-09-23-turso-connection.md`
- Unchanged（要確認のみ）: `backend/src/env.ts`, `backend/wrangler.toml`, `backend/scripts/*.ts`,
  `src/main/**`, `src/renderer/**`, `src/shared/sync-types.ts`

## Design decisions

### Critical forks resolved with the user

1. **適用レイヤー → バックエンド Worker のみ**
   - Rationale: 安定版 drizzle-orm には `node-sqlite` ドライバが無い（`0.45.3` に当 export が無い）。
     ローカル層を Drizzle 化すると、RC 依存か native モジュール（`better-sqlite3`）への付け替えが
     必要になり、Electron の rebuild / asarUnpack という既知の問題（過去 PR #8 が実際に踏んだ）を
     再発させる。得られる型安全性に対してリスクが見合わない。

2. **drizzle-orm のバージョン → 安定版 `0.45.3`**
   - Rationale: better-auth 1.7.5 の peer 範囲 `^0.45.2 || >=1.0.0-rc.1` に 0.45.3 は含まれる。
     `drizzle-orm/libsql` を使えば十分。RC を先に入れる利点は「将来ローカル層を移行するときに
     1.0 系へ一度で上げられる」程度だが、それは別の独立した変更として後段に回せる。

3. **マイグレーション方式 → `ensureSchema()`（冪等 DDL）を維持し、ドリフト検出テストを追加**
   - Rationale: M0 スパイクで「auth CLI や drizzle-kit の CLI に依存せず、Worker 起動時の冪等 DDL
     で初期化する（クレデンシャル不要・自動）」という判断が既に下されている。drizzle-kit を入れると
     wrangler / esbuild が Vite の `import.meta.glob` を解釈できない問題と、
     新たなマイグレーションランナー（＝テスト対象）が増える。代わりに、drizzle スキーマと手書き DDL
     の二重管理を**テストで封じる**（`schema.drift.test.ts`）方が費用対効果が良い。

4. **stale な `refactor/drizzle-turso-migration` ブランチ → 無視して新規に設計**
   - Rationale: PR #8 として merge 済み（`d969d8c`）だが、現行 `main` の祖先にはなっていない。
     かつその内容は「Electron ローカル libSQL embedded replica」案で、現アーキテクチャ
     （ローカル node:sqlite + Workers 同期）を置き換える別世代の設計であり、既に superseded されている。
     当該ブランチには 13k 行超の削除を伴う無関係な差分があるため、流用しない。

### 調査で確定した技術前提（すべて実測・公式確認済み）

| 前提                                                      | 確認結果                                                                                                                                                            | 効果                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `drizzle-orm/libsql` は `@libsql/client/web` を受け付ける | Cloudflare 公式が Workers では `/web` import を mandate。両者の `Client` 型は同一モジュール `@libsql/core/api` 由来                                                 | Kysely 経路で必要だった `client as any` キャストが不要になり得る                                         |
| better-auth 1.7.5 に Drizzle アダプタ同梱                 | `better-auth/adapters/drizzle` → `@better-auth/drizzle-adapter@1.7.5`。pnpm ストアには既に推移依存として存在                                                        | 直接依存に昇格するだけで導入可。バージョン bump 不要                                                     |
| peer 範囲                                                 | `@better-auth/drizzle-adapter@1.7.5` は `drizzle-orm: ^0.45.2 \|\| >=1.0.0-rc.1`                                                                                    | 0.45.3 はサポート範囲内                                                                                  |
| 既存 camelCase テーブルを再利用できる                     | アダプタ設定 `camelCase: true` ＋ drizzle のプロパティ名を better-auth のフィールド名に合わせれば、カラム名は既存の `emailVerified` / `createdAt` / `userId` のまま | **データ移行ゼロ・スキーマ変更ゼロ**                                                                     |
| トランザクションは不要                                    | アダプタの `transaction` 既定は `false`（逐次）。現状の `pushChanges` も既に 1 行ずつ逐次                                                                           | 意味論が完全に保存される。HTTP 対話型トランザクション（`HttpTransaction`）に依存しない                   |
| 条件付き upsert の移植可能性                              | drizzle の `onConflictDoUpdate({ target, set, where })` が `DO UPDATE ... WHERE` に対応                                                                             | `sync.ts` の `ON CONFLICT(id) DO UPDATE ... WHERE notes.user_id = excluded.user_id` をそのまま表現できる |
| `db.batch()` が HTTP で動く                               | drizzle の libsql session は batch で `client.migrate()` を呼ぶ。`@libsql/client@0.18.0` の `http.js:131` に `async migrate(stmts)` を実装                          | 将来 batch 化した場合も問題なし                                                                          |

### その他の実装方針

- `TursoDb` は `{ client, db }` に縮小する。`client` は `ensureSchema()` と `account-admin.ts` の
  stored procedure 経路で引き続き必要。`kysely` と `run()` は廃止する
- `sync.ts` の `toNote` / `toFolder` / `toSettings` / `toTag` / `toNoteTag` / `rawToRow` は
  drizzle が型付き値を返すため**削除**する。`Number()` / `String()` の防御的変換が不要になることが
  可読性の主要改善
- `upsertRow()` の 5 分岐は `Record<Entity, テーブル>` マップ × 1 つの `onConflictDoUpdate` に畳み込む
- `schema.ts` の出力 row 型（`NoteRow` 等）は `sync.ts` とテストが依存しているため**保持**する。
  消滅するのは Kysely 専用の `Database` インターフェースのみ
- `auth.ts` のコメントにある「素の Kysely を渡すと `Failed to initialize database adapter`」という
  障害記録は、事情が変わるため**置換**し、同等の再発防止テストに読み替える
- **`account-admin.ts` は stored procedure（`client.batch(…, 'write')`）を維持する。**
  パスワード hash の更新とセッション全削除が 1 トランザクションで保証されている。
  3 回の逐次 drizzle 呼び出しへ機械的に置換すると**この atomicity を黙って失う**ため、行わない
- 依存 `@libsql/client@^0.18.0` は**そのまま残す**（`/web` サブパスが drizzle のドライバとなるため）

## Acceptance criteria

- [x] `kysely` / `@libsql/kysely-libsql` が `backend/package.json` から消え、`backend/src` からも
      `kysely` / `Kysely` / `LibsqlDialect` の参照がゼロになる
- [x] `backend/src` に生 SQL 文字列（`SELECT` / `INSERT` / `UPDATE` / `DELETE`）が残らない
      （`account-admin.ts` の stored procedure 呼び出しと `schema.ts` の DDL は例外として明示的に許容）
- [x] `pnpm run test`（unit + backend）が green。**`auth.test.ts` の `signInEmail` ラウンドトリップが
      引き続き通る**（Drizzle アダプタ形状の回帰テストとして価値を維持）
- [x] `pnpm run typecheck` / `pnpm run lint` / `pnpm run format:check` がすべて通る
- [x] `schema.drift.test.ts` が `ensureSchema()` 実行後の実 DB を反映し、drizzle スキーマと
      手書き DDL の乖離を検出できる（意図的に DDL を壊すとテストが red になる）
- [x] Turso の既存スキーマが変化しない（`user` / `session` / `account` / `verification` の
      camelCase カラム名を維持）。**データ移行が不要**であることを説明可能なこと
- [x] `changes.payload` の wire 形式が不変（`JSON.stringify` した snake_case 行）であり、
      `src/main/sync/` 側の変更が不要であることを確認済みであること
- [x] `account-admin.ts` の atomicity が維持されている（stored procedure 呼び出しが 1 回の
      トランザクションで実行される）
- [x] `pnpm --filter @note-app/backend typecheck`（tsconfig 2 本）が通る

## Implementation outline

> **実施中の偏差（Deviations）**
>
> 1. **Slice 1 は kysely を削除しない。** 当初 outline は「依存追加と kysely 削除」を同じ slice に
>    置いていたが、`db.ts` / `auth.ts` がまだ Kysely を import しているため、そのままだと
>    Slice 1 の時点で typecheck が壊れる。削除は Slice 5（auth 差し替えと同時）へ移動した。
> 2. **ドリフト検出テストを Slice 2 へ繰り上げ。** 当初 Slice 6 に置いていた。`sync.ts` を schema の
>    上に積み上げる**前に** DDL との一致を機械的に確定させておくほうが、失敗が早く発生箇所も
>    局所化される。`schema.drift.test.ts` は当初 Slice 6 の中核成果物であり、先に着手することで
>    最大のリスク（スキーマ不一致による本番障害）を切り離せる。
> 3. **commit type は hook の許可リストに従う。** `AGENTS.md` は `build` を許可しているが、
>    commit-msg guard の許可リスト（`feat fix refactor docs test chore perf ci wip`）に
>    `build` は無い。決定的なスクリプトが非公式な記述より優先されるため `refactor` / `chore` を
>    使用する（harness 側の不整合は最終レポートで報告）
> 4. **`pnpm install` 由来の lockfile の二次的な更新を許容する。** root の `package.json` は
>    `vitest` / `@vitest/browser-playwright` / `@vitest/coverage-v8` を `"latest"` 指定している。
>    drizzle 追加のための install で 5.0.1 → 5.0.2 に更新されたが、`package.json` は変更しておらず
>    lockfile のみの差分。PR 説明で明示する。
> 5. **Slice 3/4/5/6 を 1 コミットにまとめる。** 切り替えの途中では
>    `TursoDb` の形が前後のスライスで非互換に変わるため、中間状態はファイル単位で typecheck が
>    通らない（実測した。`db.ts` だけを入れれば 13 件のエラーが出る）。
>    bisect とレビューで壊れた中間コミットが残らないよう、`db.ts` / `sync.ts` / `auth.ts` /
>    `index.ts` / `sync.db.test.ts` / `auth.test.ts` / `package.json` を単一のコミットにまとめる。

1. **依存と drizzle スキーマ** — `drizzle-orm@^0.45.3` / `@better-auth/drizzle-adapter@^1.7.5` を
   `backend` に追加。`backend/src/db/schema.ts` を新規作成（auth 4 表は camelCase、同期 6 表は
   snake_case、`settings` は複合 PK、`changes.seq` は autoincrement。`schema` を export）
2. **ドリフト検出テスト** — `backend/src/db/schema.drift.test.ts` を新規追加。`ensureSchema()` 後の
   実 DB を `PRAGMA` で読み、drizzle 定義と 1 対 1 で突き合わせる
3. **db.ts の置き換え** — `TursoDb` を `{ client, db }` に縮小。`drizzle(client, { schema })` を生成
4. **sync.ts の移行** — `selectRow` / `upsertRow` / `maxSeq` / 所有者チェック / changes 追記 /
   `pullChanges` を drizzle へ。`rawToRow` 群と `TABLE_BY_ENTITY` の生文字列テーブル名を置き換え
5. **auth.ts / index.ts / account-admin.ts** — `database: { db, type: 'sqlite' }` を
   `drizzleAdapter(db, { provider: 'sqlite', schema, camelCase: true })` へ。`index.ts` の
   `createAuth(env, getDb(env).kysely)` を drizzle ハンドル版へ。旧コメントを差替。
   `account-admin.ts` は drizzle 化しつつ stored procedure（`client.batch(…, 'write')`）を維持。
   **ここで `kysely` / `@libsql/kysely-libsql` を依存から削除する**
6. **既存テストの書き換え** — `auth.test.ts` / `sync.db.test.ts` の Kysely 前提を drizzle へ。
   `sync.test.ts` の影響を確認
7. **検証** — 下記 Verify plan / Test plan の全項目
8. **ドキュメント** — `data-model.md` に「バックエンドは drizzle-orm」を追記。
   M0 スパイク報告に「Kysely 決定は Drizzle により supersede」された旨を追記

## Verify plan

- Static analysis checks: `pnpm run typecheck`, `pnpm --filter @note-app/backend typecheck`,
  `pnpm run lint`, `pnpm run format:check`, `pnpm run build`
- Spec compliance criteria to confirm: 受け入れ基準を 1 項目ずつ確認。特に
  (a) `kysely` 参照がゼロ、(b) `backend/src` の生 SQL がゼロ（許容箇所を明示して数える）、
  (c) camelCase カラム名が変わっていないこと
- Documentation drift to check: `README.md` の Storage / Sync セクション（Kysely の記述が無ければ
  追記不要）、`docs/architecture/data-model.md`、`docs/reports/spike-2026-09-23-turso-connection.md`、
  `docs/reports/verify-test-2026-09-23-m2-sync-auth.md`（Kysely アダプタ形状の記述が現状と乖離するので、
  follow-up 注記の要否を判断）
- Evidence to capture: 上記コマンドの出力、typecheck が通ったこと、依存ツリーから kysely が消えた
  ことを確認した lockfile 差分

## Test plan

- Unit tests:
  - `sync.test.ts`: `lwwOursWins` などの pure 関数は変更なしで green のまま（回帰確認）
  - `sync.db.test.ts`: 既存の `TursoDb` を、drizzle ハンドルを載せた `@libsql/client` の
    `:memory:` に差し替える。既存アサーション（user_id 分離 / LWW / since カーソル / tombstone）を
    そのまま維持する
  - `auth.test.ts`: Kysely 構築部分を drizzle 化。`signInEmail` ラウンドトリップを維持する
    （PR #13 で実害を出した障害の回帰テストとして必ず残す）
- Integration tests: `sync.db.test.ts` が実質統合テスト（実 SQL 上での push / pull）として機能する
- Regression tests:
  - **新規 `schema.drift.test.ts`**: `ensureSchema()` 後の `PRAGMA table_info` / `PRAGMA index_list` を
    読み、drizzle スキーマのカラム名・型・NOT NULL・PK・複合 PK と 1 対 1 で突き合わせる。
    DDL を意図的に壊すと red になることを 1 度確認する
  - 既存テーブル定義の非改変: `user` / `session` / `account` / `verification` が camelCase のままで
    あることを drift テストが保証する
- Edge cases:
  - 複合 PK（`settings` の `ON CONFLICT(user_id, id)`）の upsert
  - `changes.seq` の autoincrement。現行は `lastInsertRowid` を使わず `maxSeq()` で serverSeq を
    取得しているため、その仕様を維持する
  - 未知 entity の `UnknownEntityError`（HTTP 400）が従来どおり飛ぶこと
  - 条件付き upsert の `WHERE notes.user_id = excluded.user_id` が `onConflictDoUpdate` の `where` に
    正しく載ること（他ユーザーの id を push しても書き換わらない）
- Evidence to capture: `pnpm run test` の出力（テスト件数）、drift テストが red になる確認、
  `pnpm --filter @note-app/backend typecheck` の出力

## Risks and mitigations

| リスク                                                     | 影響                                           | 緩和                                                                                                                                                                                                                                               |
| ---------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| better-auth Drizzle アダプタのフィールド名マッピング不整合 | 認証（sign-in）が壊れる。本番事故級            | `camelCase: true` ＋ 既存カラム名を維持 ＋ `signInEmail` ラウンドトリップテストを温存。Kysely 版的「公式记载の `{ db, type }` でラップ해야 `Failed to initialize database adapter` を避ける」という既存の失敗.identifier を Drizzle 版で置き換える |
| `account-admin.ts` の atomicity を失う                     | パスワード更新は成功するがセッション失効が残る | stored procedure（`client.batch(…, 'write')`）を**意図的に維持**（自動置換の禁止を本 plan に明記）                                                                                                                                                 |
| 手書き DDL と drizzle スキーマの二重管理による drift       | 本番で存在しないカラムをクエリして 500         | `schema.drift.test.ts` で機械的に検出                                                                                                                                                                                                              |
| 既存 Turso データへの影響                                  | データ損失                                     | スキーマ不変・データ移行ゼロ。`CREATE TABLE IF NOT EXISTS` のままなので再起動で自己修復                                                                                                                                                            |
| wire 形式が変わってクライアントが壊れる                    | 同期不整合                                     | `changes.payload` は `JSON.stringify(row)` のまま。`src/shared/sync-types.ts` も据置き。変更前後で JSON が一致することをテストで確認                                                                                                               |
| workerd で `nodejs_compat` が必要になる                    | Worker が起動不能                              | 現行 Kysely 構成では不要。`pnpm --filter @note-app/backend dev` で初期に確認し、必要なら `wrangler.toml` に追加（最小変更）                                                                                                                        |
| `db.batch()` / `db.transaction()` の HTTP 挙動             | 想定外の例外                                   | batch は `client.migrate()` 経由で動作確認済み。本 plan はこれらを**使わない**。使う必要が生じた場合のみ再評価する                                                                                                                                 |

## Rollout or rollback notes

- 移行はコードのみ。Turso 側のスキーマもデータも変更しないため、**Worker を再デプロイするだけで適用完了**。
  クライアント（Electron アプリ）のリリースは不要
- Rollback = `main` の `backend/` へ戻すだけ。ローカル DB は触っていないためデータの巻き戻しは発生しない
- デプロイ順序は不要（クライアントの API 契約は不変）。旧 Worker との互換性も維持される
- 切り分け容易性のため、「sync.ts の移行」と「auth.ts / index.ts の移行」は別コミットにする

## Open questions

- `backend/scripts/create-user.ts` / `reset-password.ts` は Kysely を参照していない（生 libsql
  クライアントを直接使う既存実装）ため**変更不要**。実装時に `account-admin.ts` とヘルパーを
  共有すべきかだけ確認する
  - **解消: 変更不要で確定。** 両スクリプトは `@libsql/client` を直接使い、Kysely に触れて
    いなかった。`resetPasswordForUser` の引数も `Client` のままにしたので、スクリプト側の差分ゼロ。
- `docs/reports/verify-test-2026-09-23-m2-sync-auth.md` の過去レポートを「そのまま残す」か
  「注記を足す」かは `/sync-docs` フェーズで判断する
  - **解消: 注記を足す判断。** レポート自体は当時の記録として正しいので書き換えず、末尾に
    「DB アダプタは drizzle に変わった」旨の追記を 1 ブロック入れた。
- （設計時に追加）`backend/wrangler.toml` に `nodejs_compat` が必要か
  - **解消: 不要と実測確定。** `wrangler deploy --dry-run` は compatibility warning なしで通る。
    バンドルに `Buffer.from` が残るが、原因は `drizzle-orm/sqlite-core/columns/blob.js` の
    blob / bigint カラム実装で、当スキーマは該当カラムを持たないためインスタンス化されない。
    読み込み側も `typeof Buffer !== "undefined"` でガードされている。`wrangler.toml` は無変更。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created — `docs/reports/self-review-2026-09-27-drizzle-orm-backend-migration.md`
- [x] Verification artifact created — `docs/reports/verify-2026-09-27-drizzle-orm-backend-migration.md` (verdict: pass)
- [x] Test artifact created — `docs/reports/test-2026-09-27-drizzle-orm-backend-migration.md` (verdict: pass; 178/178 after the /cross-review fixes)
- [x] Cross-review artifact created — `docs/reports/cross-review-triage-drizzle-orm-backend-migration.md`
      (4 findings, all ACTION_REQUIRED, all fixed in `2c27546`; 7 negative tests prove the new
      assertions are non-vacuous)
- [x] PR created — https://github.com/Makky1220/Makky1220/note-app-desktop/pull/15 (`refactor: Cloudflare Workers backend を Kysely から drizzle-orm へ移行`)

### Slice progress

| Slice | 内容                                                      | Commit    | Gate  |
| ----- | --------------------------------------------------------- | --------- | ----- |
| 1     | 依存追加 + drizzle スキーマ定義                           | `dc24518` | green |
| 2     | スキーマ drift テスト + drizzle 側 index 定義             | `001514f` | green |
| 3–6   | Kysely から drizzle へ一括切り替え（原子的に 1 コミット） | `bdb6128` | green |

- Slice 3〜6 を 1 コミットにまとめた理由は Deviation 5 のとおり（中間状態は typecheck が通らない）。
- Slice 2 の drift テストは 42 ケース。DDL を意図的に 5 通り壊して
  すべて red になることを確認済み（列名の camelCase 改変 / 非 PK 列の NOT NULL 解除 /
  index 削除 / 複合 PK の単一化 / 列削除）。
- 追加した `changes.payload` の wire 形式テストは、`rowColumns` が `user_id` を含むように
  壊すと red になることを実際に確認済み。
- 全 gate 通過: backend typecheck / root typecheck / lint / format:check / test（164 件）/ build。
