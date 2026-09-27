# Cross-review triage report: **drizzle-orm backend migration**

- Date: 2026-09-27
- Plan: `docs/plans/archive/2026-09-27-drizzle-orm-backend-migration.md`
- Base branch: `main` (`6a1669f`)
- Driver: opencode (`opencode/big-pickle`)
- Reviewer: opencode (`opencode/space-bunny-free`, driver とは別モデル)
- Triager: OpenCode (main context, implementation-aware)
- Self-review cross-ref: yes
- Cycle: 1/2
- Total reviewer findings: 4
- After triage: ACTION_REQUIRED=4, WORTH_CONSIDERING=0, DISMISSED=0

## 実行 环境に関する注記

cross-review は 4 回試行した。最初の 2 回はレビュー自体に失敗したため、
**レビュアー出力を 1 つも採用していない**。採用したのは 3 回目の出力だけである。

| 試行 | モデル                                                       | 結果                                                                                                                                                       |
| ---- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `opencode/nemotron-3.5-lightning-free`                       | 差分を渡したが好奇心でリポジトリを探索し始め（16 ツール呼び出し）、レビュー本文を**出力しないまま**終了。`Let me try running the sync tests...` で打ち切り |
| 2    | `opencode/gpt-5.5`                                           | `provider.quota` 402 `Insufficient account funds`。有償モデルの予算なし                                                                                    |
| 3    | `opencode/nemotron-3.5-lightning-free`（隔離 cwd・差分のみ） | `provider.internal` 504 `Upstream idle timeout exceeded` を 2 回受け、内部で再試行して 20 分でタイムアウト                                                 |
| 4    | `opencode/space-bunny-free`（隔離 cwd・差分のみ）            | **採用**。4 件の指摘を構造化して出力                                                                                                                       |

試行 3 の途中出力（比較本身就支持した内容）は以下の 2 点で、試行 4 の出力と一致した。

- 優先度 1（cross-user 漏洩）: 指摘なし
- 優先度 2（SQL セマンティクス等価）: 指摘なし

試行 1〜3 の副産物として once 判明した harness 側の改善余地（レビュアーを
リポジトリ内有で走らせると探索に budget を浪費する）は、本 PR のスコープ外。
`/audit-harness` の担当。

## Triage context

- Active plan: `docs/plans/archive/2026-09-27-drizzle-orm-backend-migration.md`
- Self-review report: `docs/reports/self-review-2026-09-27-drizzle-orm-backend-migration.md`
- Verify report: `docs/reports/verify-2026-09-27-drizzle-orm-backend-migration.md`
- Test report: `docs/reports/test-2026-09-27-drizzle-orm-backend-migration.md`
- Implementation context summary:
  本変更は「手書き DDL（`backend/src/schema.ts`）= 実スキーマの source of truth」と
  「drizzle 定義（`backend/src/db/schema.ts`）= 型付きビュー」を**二重管理**する。
  drizzle-kit の生成マイグレーションを採用していないため、`schema.drift.test.ts` が
  二者の drift を検出する唯一の防護線である。レビュアーはこの drift テストの
  2 つの穴と、`ON CONFLICT` 周りの運用上の穴を指摘した。**4 件すべて実在し、
  4 件すべて本 PR で修正済み。**

## ACTION_REQUIRED

| #   | Reviewer finding                                                                                                                                                                                                                              | Triage rationale                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Affected file(s)                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | **MEDIUM** `schema.drift.test.ts` の「UNIQUE 制約が一致する」テストが空振り。`indexNames()` が `sqlite_autoindex_*` を除外するため、カラム単位の `.unique()` を観測できず、片方向の包含確認しかしていない。                                   | **実在。実測で確定。** 実測値: drizzle 0.45.3 の `getTableConfig()` は 10 テーブルすべてで `uniqueConstraints=[]` を返す（カラム単位 `.unique()` はこの配列に出ない。実体は `config.columns[].isUnique`）。`expectedUnique` が常に空集合 → ループ本体が 1 度も走らず、**アサーション 0 回のテスト**になっていた。ファイル冒頭が「唯一の防護線」と宣言しているファイル内の空振りは「テストが無い」より悪い。`session.token`（better-auth が `signInEmail` で必要）と `user.email` が未検査だった。→ 修正: `PRAGMA index_list` を `origin` で分類（`pk` のみ除外）する専用 reader `uniqueColumnSets()` と、drizzle 側の `drizzleUniqueColumnSets()`（`uniqueConstraints` + `isUnique` の和集合）を追加し、**両方向の集合一致**で比較。                                                                                                                                          | `backend/src/db/schema.drift.test.ts`                 |
| 2   | **MEDIUM** `PragmaColumn.dflt_value` が宣言されているが一度も読まれず、既定値が比較されていない。`changes.created_at` の既定値は `pushChanges` が値を渡さず依存している。                                                                     | **実在。実測で確定。** ファイル全体で `dflt_value` の参照は interface 宣言 1 件のみ。他次元（型 / NOT NULL / PK / UNIQUE）は全部検査しているのに既定値だけ漏れていたため、網羅とと誤解させる。`changes.created_at` の DEFAULT を 1 文字変えると全 sync 書き込みが `NOT NULL constraint failed` で 500 になり、テストは 1 つも赤くならない。`unixepoch()`（秒）に変えた場合は sync は動き続けながら change-log の時刻が 1000 倍ずれる。→ 修正: `drizzleDefaultToSql()`（`sql\`...\``は`queryChunks`から展開）と`normalizeDfltValue()`（SQLite のシングルクォートを外す）を追加し、既定値を第 4 の drift 次元として両方向で比較。                                                                                                                                                                                                                                               | `backend/src/db/schema.drift.test.ts`                 |
| 3   | **LOW** `ON CONFLICT ... DO UPDATE` 経路がテストで一度も実行されず、tenant ガード（`where: sql\`${t.user_id} = excluded.user_id\``）が未検証。cross-user テストは `accepted === 0` しか見ておらず、被害者の行が残っているかを確認していない。 | **部分的に誤りだが、指摘の骨幹は正しい。** レビュアーは「`DO UPDATE` が dead」と主張しているが。実際には `sync.db.test.ts:168` の LWW テストが 3 回目の push（`note('n1', 5100)` → `accepted === 1`）で `notes` の `DO UPDATE` を実行済み。ただし **他の 4 entity は未実行**だった。`tags` のテストは 2 回目が stale で rejected になり `DO UPDATE` に到達しない。drizzle がガードを SQLite が受け付けない形で出力していた場合、`folders` / `tags` / `note_tags` / `settings` の実衝突で 500 になり CI は緑のまま。→ 修正: 5 entity すべてで「初回 insert → 2 回目 update」を強制するテストを追加（行数と `updated_at` を直接読み戻す）。あわせて被害者の行を DB から直接読み戻して `title` / `content` / `user_id` / `updated_at` の一致を assert するテストを追加。                                                                                                         | `backend/src/sync.db.test.ts`                         |
| 4   | **LOW** 読み書き経路の防御的型変換（`toNote` 等の `String()` / `Number()` / `== null ? default : value`）が削除された。要領に nullable キーが欠けると `r.deleted_at` が `undefined` になり、drizzle は `set` から落在させ、既存値が残る。     | **実在。実測で新旧挙動の差を確定。** ソース確認: `drizzle-orm/utils.js` の `mapUpdateSet` は `Object.entries(values).filter(([, value]) => value !== void 0)`。挙動実測: 旧実装（生 SQL + bind）は `undefined cannot be passed as argument to the database` で**派手に失敗**（500 → client が正しい payload でリトライ）。新実装は**無言の部分書き込み**（`title` / `updated_at` だけ更新され `deleted_at` は 5000 のまま）。結果として tombstone が二度と消せず、`folder_id` / `parent_id` が外れなくなる。**旧実装より悪い挙動**であり、`/test` の回帰テスト網も（旧テストは全て完全な行しか push しておらず、キーの欠落を再現していなかった）漏れていた。→ 修正: 境界に `nullable()` を追加し、NULL 許容カラム 7 箇所（`deleted_at` ×5 / `folder_id` / `parent_id`）の `values` と `set` 両方を `nullable(...)` で包んだ。tombstone 解除と folder 解除の回帰テストを追加。 | `backend/src/sync.ts` / `backend/src/sync.db.test.ts` |

## WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |

（該当なし）

## DISMISSED

| #   | Reviewer finding | Dismissal reason | Category |
| --- | ---------------- | ---------------- | -------- |

（該当なし）

## 検証: 修正後のテストが空振りしないことの証拠

指摘 1・2 は「テストを書いただけ」で_red にならないため、**意図的に壊して赤くなることを確認**した。
指摘 3・4 も同様。

| ID  | 意図的な破損                                                             | 結果                                                                                                    |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| A   | drizzle 側 `session.token` から `.unique()` を削除                       | `session` の「UNIQUE 制約が一致する」が **red**                                                         |
| E   | drizzle 側 `notes.title` に `.unique()` を追加                           | `notes` の「UNIQUE 制約が一致する」が **red**                                                           |
| B   | DDL `changes.created_at` の既定値を `unixepoch() * 1000` → `unixepoch()` | `changes` の「既定値（DEFAULT）が一致する」が **red**（`DDL=unixepoch() / drizzle=unixepoch() * 1000`） |
| C   | DDL `changes.created_at` の `DEFAULT` を削除                             | 同上 **red**（`DDL=(なし) / drizzle=unixepoch() * 1000`）                                               |
| D   | drizzle 側 `notes.title` の既定値を `''` → `'untitled'`                  | `notes` の「既定値」が **red**                                                                          |
| F   | 指摘 4 の `nullable()` 修正を revert                                     | 追加した tombstone 解除・folder 解除の 2 テストが **red**                                               |
| G   | `tags` の conflict target を `id` → `[user_id, id]` に誤り               | 6 テストが **red**（`DO UPDATE` 分岐テストを含む）                                                      |

**修正後の全テスト**: backend 77 件 green（cross-review 前は 63 件）。
drift テスト 52 件（cross-review 前は 42 件、+10 = 既定値 次元）。
リポジトリ全体: `./scripts/run-verify.sh` exit 0、`format:check` green、
root / backend 両 typecheck green、`lint` 0 warning。

## 参照: cross-review が自力で確認した「指摘なし」領域

レビュアーは優先度 1 と 2 について指摘なしと報告した。当方が追試した結論も一致する。

- **cross-user 漏洩**: `sync.ts` の 12 クエリすべて `user_id` 述語あり
  （`find` ×5 / `ownerOf` ×4 / `maxSeq` / `pullChanges`）。書き込みは 6 箇所すべて
  リクエスト由来の `userId` を_pin_ し、5 つの `set` 句のいずれにも
  `user_id` / `id` が含まれない。`ownerOf` は唯一の非スコープ クエリだが射影するのは
  `user_id` のみで、判定にのみ使い書き込みはしない。`rowColumns()` が `user_id` を落とす。
- **SQL セマンティクス等価**: 旧生 SQL と新 drizzle をエンティティごとに
  1 対 1 で突合。`ON CONFLICT` target、`DO UPDATE SET` の列と順序、
  `WHERE t.user_id = excluded.user_id` ガード、`settings` の複合 PK とガード無し、
  `changes` 挿入が `created_at` を渡して DDL 既定値に委ねる点、
  `LIMIT 1000` / `ORDER BY seq ASC` / `seq > since` / `maxSeq` の
  `ORDER BY seq DESC LIMIT 1 → 0` まで一致。
  `TABLE_BY_ENTITY` によるテーブル名文字列補間は廃止され、entity → table は静的 record。
