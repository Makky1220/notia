# Test report: backend Kysely → drizzle-orm 移行

- Date: 2026-09-27
- Plan: `docs/plans/archive/2026-09-27-drizzle-orm-backend-migration.md`
- Tester: main session（`tester` サブエージェントは本ハーネスに存在しないためインライン実行）
- Scope: backend プロジェクト（unit + backend = 164 件）。加えて base（`6a1669f`）とのカバレッジ比較、
  NOTE: 164 is the count at the time of the /test phase. /cross-review then added 14 more; current total is 178. See "Follow-up" at the end of this report.
  および受け入れ基準 AC5 / AC7 に対応する**負のテスト**（意図的な壊し → red 確認 → 復元）。
- Evidence: `docs/evidence/test-2026-09-27-drizzle-orm-backend-migration.log`

## Test execution

| Suite / Command                                                          | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------------------------------------ | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-test.sh`（`vitest run --project unit --project backend`） | 164   | 164    | 0      | 0       | 750ms    |
| └ `src/main/db/repositories.test.ts`（unit）                             | 25    | 25     | 0      | 0       | 22ms     |
| └ `src/main/sync/sync-store.test.ts`（unit）                             | 20    | 20     | 0      | 0       | 21ms     |
| └ `src/shared/keymap.test.ts`（unit）                                    | 32    | 32     | 0      | 0       | 7ms      |
| └ `src/renderer/src/lib/markdown-commands.test.ts`（unit）               | 12    | 12     | 0      | 0       | 4ms      |
| └ `src/main/import-export.test.ts`（unit）                               | 5     | 5      | 0      | 0       | 47ms     |
| └ `src/shared/keymap-catalog.test.ts`（unit）                            | 5     | 5      | 0      | 0       | 1ms      |
| └ `src/main/db/schema.test.ts`（unit）                                   | 2     | 2      | 0      | 0       | 0ms      |
| └ `backend/src/db/schema.drift.test.ts`                                  | 42    | 42     | 0      | 0       | 7ms      |
| └ `backend/src/sync.db.test.ts`                                          | 14    | 14     | 0      | 0       | 21ms     |
| └ `backend/src/sync.test.ts`                                             | 5     | 5      | 0      | 0       | 1ms      |
| └ `backend/src/auth.test.ts`                                             | 2     | 2      | 0      | 0       | 280ms    |
| base（`6a1669f`）の backend プロジェクト（比較用）                       | 20    | 20     | 0      | 0       | 788ms    |

`run-test.sh` は exit 0、`All verifiers passed.`。`auth.test.ts` の stderr に `[Better Auth]: Invalid password` が
出るが、これは「旧パスワードでサインインできない」ことを検証しているケースの**想定内**のログ（テストは pass）。

## Coverage

`npx vitest run --project backend --coverage.enabled --coverage.include='backend/src/**/*.ts'`

| 指標       | base（`6a1669f`） | 本ブランチ | 変化     |
| ---------- | ----------------- | ---------- | -------- |
| Statements | 56.95%            | **67.26%** | +10.31pt |
| Branches   | 55.26%            | **69.87%** | +14.61pt |
| Functions  | 50.00%            | **66.00%** | +16.00pt |
| Lines      | 59.39%            | **70.32%** | +10.93pt |

ファイル別（本ブランチ）:

| File                                | % Stmts | % Branch | % Funcs | 未カバー行                                                                                                                                                      |
| ----------------------------------- | ------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account-admin.ts`                  | 100     | 100      | 100     | —                                                                                                                                                               |
| `auth.ts`                           | 100     | 100      | 100     | —                                                                                                                                                               |
| `schema.ts`（DDL / `ensureSchema`） | 100     | 100      | 100     | —                                                                                                                                                               |
| `db/schema.ts`（drizzle 定義）      | 89.47   | 100      | 75      | 43, 55（`.references(() => user.id)` のコールバック本体。遅延実行されるため未到達）                                                                             |
| `sync.ts`                           | 71.92   | 69.13    | 77.41   | 73（`unknownEntity` の throw）、110（`hasRequiredFields` の default 到達）、377（`ownerOf` の interface ダミー）、476-516（Hono ルータ。Worker runtime が要る） |
| `db.ts`                             | 0       | 100      | 0       | 30-35（`createDb`。`Env` が必要）                                                                                                                               |
| `index.ts`                          | 0       | 100      | 0       | 20-53（Worker のエントリポイント。workerd が要る）                                                                                                              |
| `env.ts`                            | 0       | 0        | 0       | 全体（型のみ）                                                                                                                                                  |

- Notes: 未カバーは base と同じ範囲（`createDb` / `index.ts` / Hono ルータ / `env.ts`）。**新規に未カバーが増えた箇所はない**。
  カバレッジは 4 指標すべてで改善している。`scripts/check-coverage.sh` の閾値（既定 80%）は本変更の
  スコープ外であり、本ブランチは base と同じ構成なので判定結果も変わらない（base が閾値未満なら本ブランチも）。

## Failure analysis

| Test | Error | Root cause | Proposed fix |
| ---- | ----- | ---------- | ------------ |

失敗ゼロ。以下の negative test は**意図的に** red になることを確認したもので、最終的に全件 green に戻した。

| Negative test                                                                   | 結果                                                                     | 復元後    |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------- |
| DDL の `emailVerified` → `email_verified` に改名                                | `schema.drift.test.ts > user > カラム名・型・NOT NULL が一致する` が red | 42 passed |
| DDL の `user.name` から `NOT NULL` を削除                                       | 同上                                                                     | 42 passed |
| DDL の `idx_changes_user_seq` を無効化                                          | `インデックス宣言が DDL と一致する` が red                               | 42 passed |
| DDL の `settings` の複合 PK → 単一 PK                                           | `settings > 主キー（単一・複合とも）が一致する` が red                   | 42 passed |
| DDL から `user.image` 列を削除                                                  | `user > カラム名・型・NOT NULL が一致する` が red                        | 42 passed |
| `rowColumns` から `user_id` の除去を無効化（`user_id` を漏らす）                | `sync.db.test.ts` 1 件 red（`changes.payload` の wire 形式契約テスト）   | 14 passed |
| drizzle の `emailVerified` **プロパティ名のみ** snake_case 化（列名は据え置き） | `auth.test.ts` 2 件 red（`BetterAuthError: Drizzle schema mismatch`）    | 2 passed  |
| `drizzleAdapter` の `camelCase: true` を削除                                    | **green のまま**（2 passed） = ランタイムでは参照されないことの証明      | —         |

## Regression checks

| Previously broken behavior                                                                                 | Status          | Evidence                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| better-auth の DB アダプタ不整合で `Failed to initialize database adapter` になる（PR #13 導入直後の実害） | **still fixed** | `auth.test.ts > signInEmail が user 作成済みの in-memory libsql 上で成功する` が pass。アダプタを Kysely から drizzle に差し替えても**同じテストが同じ形で green** を保つ = 回帰テストとしての価値を維持                    |
| `resetPasswordForUser` で再発行したパスワードでサインインできる（旧パスワード・未登録メールは失敗）        | **still fixed** | `auth.test.ts` 2 件目が pass。`client.batch(..., 'write')` を生 SQL のまま保持したため atomicity も維持                                                                                                                     |
| 他ユーザーの `id` を push しても上書きされない（user_id 分離）                                             | **still fixed** | `sync.db.test.ts > rejects a foreign id owned by another user without leaking content` が pass。`ownerOf` の事前チェックと `onConflictDoUpdate` の `where` ガードの二重防御が両方とも機能                                   |
| 未知 entity を silent drop しない（`UnknownEntityError` → HTTP 400）                                       | **still fixed** | `sync.db.test.ts > 未知 entity は silent drop せず明示的に拒否する` が pass。`hasRequiredFields` の `default: return unknownEntity(entity)` と `storeFor` の `?? unknownEntity(...)` の 2 経路を網羅                        |
| 既存テーブル定義の非改変（camelCase のまま）                                                               | **still fixed** | `schema.drift.test.ts` が `user` / `session` / `account` / `verification` の全 4 表で カラム名・型・NOT NULL・PK・UNIQUE を DDL と突合。drizzle 定義側を変えれば red になる（`emailVerified` プロパティ名変更の実験で確認） |
| ローカル `node:sqlite` 層の無変更                                                                          | **still fixed** | `src/main/db/repositories.test.ts` 25 件 / `src/main/db/schema.test.ts` 2 件 / `src/main/sync/sync-store.test.ts` 20 件がすべて pass。`git diff --name-only 6a1669f..HEAD -- src/` は出力なし                               |

### Plan の Edge cases との対応

| Plan の edge case                                                                                     | カバーするテスト                                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 複合 PK（`settings` の `ON CONFLICT(user_id, id)`）の upsert                                          | `settings は user_id ごとに (id=local) を持ち、相互に見えない`、`note_tag の複合 id が他ユーザーの行と衝突しても分離される`、`schema.drift.test.ts > settings > 主キー（単一・複合とも）が一致する` |
| `changes.seq` の autoincrement。`lastInsertRowid` を使わず `maxSeq()` で serverSeq を取得する         | `since カーソルは増分のみ返し nextSeq を進める`（`serverSeq` の連続性与 `nextSeq` の単調性を確認）                                                                                                  |
| 未知 entity の `UnknownEntityError`（HTTP 400）が従来どおり飛ぶ                                       | `未知 entity は silent drop せず明示的に拒否する`（`rejects.toThrow(UnknownEntityError)`）                                                                                                          |
| 条件付き upsert の `WHERE notes.user_id = excluded.user_id` が `onConflictDoUpdate` の `where` に載る | `rejects a foreign id owned by another user without leaking content` + `tag / note_tag でも LWW が（新←古で rejected + 引き戻し）`                                                                  |
| `changes.payload` の wire 形式不変                                                                    | `changes.payload は user_id を含まない snake_case 行の JSON である`（負のテストで red を確認済み）                                                                                                  |
| 5 エンティティ（note / folder / settings / tag / note_tag）の LWW・分離・tombstone                    | `sync.db.test.ts` の 14 ケースが全エンティティを網羅（folder は既存ケースに含まれる）                                                                                                               |

## Test gaps

1. **Hono ルータと Worker エントリポイントが未テスト** — `index.ts`（0%）、`sync.ts:476-516`（0%）、
   `db.ts:createDb`（0%）。`c.var.db` の受け渡し、401/400 のステータスコード、`safeSince` の
   クエリパラメータ検証（`Number.isFinite` チェック）はコード読んで確認するしかない。
   Closing this needs a workerd-compatible test env (e.g. `@cloudflare/vitest-pool-workers`). Same state as base.
   Not a gap introduced by this change.
2. **`env.ts` が 0%** — 型のみ。実害なし
3. **Turso 実接続 E2E が未実施** — `TURSO_URL` / `TURSO_AUTH_TOKEN` 未投入のため。HTTP トランスポート
   （`@libsql/client/web`）固有の挙動、リモートの AUTOINCREMENT、実データ混在時の LWW は未確認。
   環境制約であり実装の欠陥ではない
4. **`changes.payload` の accepted 経路は leak を検出できない** — payload はクライアント提供行の
   `JSON.stringify` なので、`rowColumns` が壊れていても accepted 経路では表面化しない。DB 由来の
   `rejected` 経路を別途 assert することでカバーしている（負のテストで red を確認）。テスト設計上の
   制約であり、穴としては**塞いでいる**が、accepted 経路そのものの保護は「型（`Omit<T, 'user_id'>`）」
   に任せている
5. **`account-admin.ts` の batch 失敗時のロールバック** — `client.batch` は単一トランザクションなので
   原子性は保証されるが、SQL 実行時に失敗した場合の挙動はテストしていない（失敗を注入する仕組みが無い）
6. **storybook プロジェクト** — `run-test.sh` の scope は `changed` で unit + backend のみ。storybook の
   Known 3 red in storybook (`docs/tech-debt/2026-09-26-note-tags.md`) — same on base, unrelated to this change.

## Verdict

- Pass: **yes** — `./scripts/run-test.sh` exit 0、164/164 pass、failed 0、skipped 0。
  NOTE: 164/164 is the /test-phase snapshot. /cross-review then added 14 tests; 178/178 green after the fixes (evidence in the "Follow-up" section below).
  カバレッジは 4 指標すべてで base を上回った。受け入れ基準に対応する 7 通りの負のテストはすべて
  想定どおり red になり、復元後は全件 green
- Fail: **なし**
- Blocked: **なし**

---

## Follow-up: regression tests added by /cross-review

All four cross-review findings were fixed, and regression tests were added so the
fixes cannot silently regress. Details:
`docs/reports/cross-review-triage-drizzle-orm-backend-migration.md`.

| Test added                                                    | Finding | What it now catches                                                             |
| ------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------- |
| drift: `DEFAULT` values must match (one per table, 10 tables) | #2      | Any edit to the DDL default for `changes.created_at`                            |
| drift: `UNIQUE` constraints compared in both directions       | #1      | A `UNIQUE` silently dropped or added for `session.token` / `user.email`         |
| `ON CONFLICT DO UPDATE` branch forced for all 5 entities      | #3      | drizzle emitting a conflict target or tenant guard SQLite rejects               |
| a tombstoned row can be cleared again                         | #4      | `mapUpdateSet` dropping `undefined` from the `SET` clause                       |
| `folder_id` becomes NULL (note unlinked from its folder)      | #4      | same, for a second nullable column                                              |
| another user's push leaves the victim's row unchanged         | #3      | Victim row read straight from the DB instead of only asserting `accepted === 0` |

**Measured test counts**

| Suite                           | Before cross-review  | After   | Delta |
| ------------------------------- | -------------------- | ------- | ----- |
| backend                         | 63                   | **77**  | +14   |
| whole repo (`unit` + `backend`) | 121 (base `6a1669f`) | **178** | +57   |
| `schema.drift.test.ts`          | 42                   | 52      | +10   |

**Proof the new assertions are non-vacuous.** Each was verified by deliberately
breaking the code and confirming the test goes red, then restoring:

| ID  | Deliberate break                                                       | Result                                                                          |
| --- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A   | removed `.unique()` from drizzle `session.token`                       | `session` UNIQUE test **red**                                                   |
| E   | added `.unique()` to drizzle `notes.title`                             | `notes` UNIQUE test **red**                                                     |
| B   | DDL `changes.created_at` default `unixepoch() * 1000` -> `unixepoch()` | `changes` DEFAULT test **red** (`DDL=unixepoch() / drizzle=unixepoch() * 1000`) |
| C   | removed the `DEFAULT` from DDL `changes.created_at`                    | `changes` DEFAULT test **red** (`DDL=(none) / drizzle=unixepoch() * 1000`)      |
| D   | drizzle `notes.title` default `''` -> `'untitled'`                     | `notes` DEFAULT test **red**                                                    |
| F   | reverted the `nullable()` coercion                                     | both new tombstone/unlink tests **red**                                         |
| G   | wrong `tags` conflict target (`id` -> `[user_id, id]`)                 | 6 tests **red**                                                                 |

**Final state after these fixes**: `./scripts/run-test.sh` exit 0, 178/178 pass,
0 failed, 0 skipped. `format:check` green, root and backend typecheck green,
`lint` 0 warnings.
