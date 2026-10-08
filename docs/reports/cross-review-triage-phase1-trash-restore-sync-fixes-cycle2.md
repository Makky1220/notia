# Cross-review triage report: phase1 trash/restore/sync-fixes (cycle 2)

- Date: 2026-10-08
- Plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`
- Base branch: main（`5c66748` merge-base）
- Driver: opencode
- Reviewer: opencode（`opencode/nemotron-3-ultra-free` via separate `opencode run` subprocess）
- Triager: Big Pickle (opencode, main context)
- Self-review cross-ref: yes（cycle 2 addendum: clean-bill）
- Cycle: 2/2 (cap reached)
- Total reviewer findings: 11（diff findings 10 + INFO 1）
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=1, DISMISSED=10

## Triage context

- 前回（cycle 1）の ACTION_REQUIRED 2 件は `63a9022 fix(sync): make purged_at monotonic and round server retention` で修正済み。cycle 2 は全 diff を再レビュー
- 検証済み実装コンテキスト:
  - `pushChanges` / `sweepPurgedRows` の無トランザクション逐次実行は Phase 1 以前からの既存パターン（全 entity）。Phase 1 は purged 受領時に `upsertPurged`（ledger）を 1 文追加
  - クライアントは push 失敗で outbox を保持しリトライ。retry は upsert / ledger を冪等に再実行して自己修復
  - `sweepExpiredTrash` は `repositories.ts:438-458` で「ゴミ箱（deleted_at のみ）を retention 後に purge 化」するだけ。purged 行の物理削除はサーバー sweep と、pull で purged 変更を受領した時の `applyRemoteRow` のみ
  - pull の broadcast（`sync-engine.ts:255-263`）はループ完了後の 1 回
  - drizzle の `sql`${...}` テンプレートは値をバインドパラメータ化する（生文字列結合ではない)
- cycle 1 で DISMISSED とした「changes ログ未掃除 / pull ループ再適用 / MAX_PULL_PAGES / purged_at index / 契約 reserved / HTTP ハーネス」は cycle 2 でも再指摘されたため、更新 triage で再確認

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
|     | （該当なし）     |                  |                  |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                                                                                               | Triage rationale                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Affected file(s)           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| P1  | `pushChanges` が行単位のトランザクションを持たず、`upsert` 成功後に `upsertPurged`（ledger）が失敗すると「purged なのに ledger 無し」の行が生じ得る（HIGH #1） | 軸 1: debatable — 通常運用では retry が ledger を修復するが、transient 失敗 + 30 日間リトライ無し + 古い端末の再 push の複合で、物理削除後の復活窓が理論上あり得る（Phase 1 が追加した ledger 文固有の窓）。軸 2: debatable — 修正は `pushChanges` の行処理を `db.transaction` / `db.batch` で原子化する中規模リファクタで、バッチ API の可用性確認と最もホットな同期経路への変更を伴う。狭い hardening 目的としては費用対効果が微妙。将来の hardening 候補として PR の Known gaps に記録するのが妥当 | `apps/backend/src/sync.ts` |

## DISMISSED

| #   | Reviewer finding                                                                                                               | Dismissal reason                                                                                                                                                                                                                                                                  | Category           |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| P2  | `sweepPurgedRows` がユーザー単位のトランザクションを持たず、notes 削除成功後に note_tags 削除が失敗すると孤児が残る（HIGH #2） | 影響は「次回日次 sweep までの容量残留」のみで自己修復する（孤児 note_tags は sweep の `note_id NOT IN (clean notes)` 条件で次回捕捉。クライアント `sweepOrphanNoteTags` も同条件）。データ不整合なし                                                                              | context-aware-safe |
| P3  | pull ループが全ページ成功後にのみ broadcast するため、途中失敗時に適用済みページが UI に反映されない（MEDIUM #3）              | 途中失敗は cursor 不変 + LWW 冪等で次回 pull が再適用し、その時点で broadcast される（`sync-engine.ts:252-263`）。進捗表示の改善は UX 好みで、correctness 上の欠陥ではない                                                                                                        | context-aware-safe |
| P4  | `changes` テーブルが無尽蔵に伸びる（MEDIUM #4）                                                                                | cycle 1 の F2 と同一。pull 用変更ログの design-inherent な性質で Phase 1 起因ではない。cursor 追跡型 pruning は計画外の将来課題（lagging client を壊すため慎重実装が必要）                                                                                                        | out-of-scope       |
| P5  | `MAX_PULL_PAGES = 100` で 1 回の同期が 10 万件上限（MEDIUM #5）                                                                | 計画に明記した safety valve で、`nextSeq <= since` ガードと併せて異常を打ち切る。超過分は次回同期で収束（LWW 冪等）。reviewer 自身も「safety valve, not a bug」と cycle 1 で結論                                                                                                  | context-aware-safe |
| P6  | `purged_at` に index が無い（LOW #6）                                                                                          | cycle 1 の F10 と同一。個人ノートアプリ規模（<10k 行）で日次スキャンは無視できる。v5 追加は migration churn のみで費用対効果低い                                                                                                                                                  | context-aware-safe |
| P7  | クライアントがオフライン時に purge 行を物理削除しない（LOW #7）                                                                | 設計どおりの「marker + 遅延解放」。全クエリ・FTS から不可視（`deleted_at IS NOT NULL` のまま）で表示影響なし、次回 pull で解消。本 review を契機に `docs/architecture/data-model.md` の記述（「sweep が最終的に消す」→「pull の applyRemoteRow が消す」）を実装に合わせて修正済み | context-aware-safe |
| P8  | 契約の all-entity `purged_at` に reserved コメントが無い（LOW #8）                                                             | cycle 1 の F9 と同一。optional フィールドで無害・plan 方針どおり                                                                                                                                                                                                                  | style-preference   |
| P9  | `sweepPurgedRows` の `sql` テンプレートで user_id を文字列結合（LOW #9）                                                       | false positive。drizzle の `sql`${...}` は値をバインドパラメータ化し、`user_id` も DB 由来（`selectDistinct(user_id)`）でユーザー入力ではない                                                                                                                                     | false-positive     |
| P10 | purge 時の FTS UPDATE trigger が title/content 変更なしでも再index（INFO #10）                                                 | 正しさに影響なし、puge 1 回あたりの微小な CPU/IO。WHEN ガード追加は schema migration churn を伴う                                                                                                                                                                                 | style-preference   |
| P11 | backend に HTTP 統合テストハーネスが無い（INFO #11）                                                                           | `docs/tech-debt/2026-10-08-backend-http-sync-test-harness.md` に記録済み                                                                                                                                                                                                          | already-addressed  |

## Notes（cycle 2 で修正したドキュメント）

- `docs/architecture/data-model.md` の purge 説明を実装に合わせて修正: 「ローカルの retention sweep（`sweepExpiredTrash`）が最終的に消します」→「物理削除は pull で自分の purge 変更を受領した時の `applyRemoteRow` のみ。オフライン中は不可視のまま残り、次回 pull で解消」
