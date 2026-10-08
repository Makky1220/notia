# Cross-review triage report: phase1 trash/restore/sync-fixes

- Date: 2026-10-08
- Plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`
- Base branch: main (`5c66748` merge-base)
- Driver: opencode
- Reviewer: opencode (`opencode/nemotron-3-ultra-free` via separate `opencode run` subprocess)
- Triager: Big Pickle (opencode, main context)
- Self-review cross-ref: yes (`docs/reports/self-review-2026-10-08-phase1-trash-restore-sync-fixes.md`)
- Cycle: 1/2
- Total reviewer findings: 15 (10 diff findings + 5 test-coverage notes)
- After triage: ACTION_REQUIRED=2, WORTH_CONSIDERING=0, DISMISSED=13

## Triage context

- Active plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`（Critical Fork 1 が「マーカー + 定期物理削除」、purged 優先 LWW を設計判断として明記）
- Self-review report: `docs/reports/self-review-2026-10-08-phase1-trash-restore-sync-fixes.md`（low 2 件 / info 2 件。サーバー `retentionForUser` の丸め不一致を low で記録済み）
- Verify report: `docs/reports/verify-2026-10-08-phase1-trash-restore-sync-fixes.md`（AC 9/10 verified、format baseline 5 件は pre-existing）
- Implementation context summary:
  - クライアント `purgeNote` は `deleted_at IS NOT NULL AND purged_at IS NULL` の行にのみ `purged_at` を立てる → ローカルで「purged ⟹ deleted」の不変条件が成り立つ
  - `searchNotes` は FTS / LIKE の両経路とも `deleted_at IS NULL` でフィルタ
  - purge は 3 層で復活防止（LWW purged 優先 → ledger 拒否 → 物理削除後も ledger 残留）
  - クライアント sweep は「ゴミ箱（deleted のみ）を retention 後に purge 化する」段階、サーバー sweep は「purged 行を retention 後に物理削除する」段階という 2 段ライフサイクル（計画の設計）
  - `changes` テーブルは pull 用の変更ログで全エンティティ分が無尽蔵に伸びる前提（既存設計。Phase 1 起因ではない）

## ACTION_REQUIRED

| #   | Reviewer finding                                                                                                                                          | Triage rationale                                                                                                                                                                                                                                                                                                                    | Affected file(s)                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| F1  | `lwwOursWins` の purged×purged で incoming が常勝し、過去日時の `purged_at` 再 push が新しい `purged_at` を上書きできる（HIGH #1）                        | 実際の実装と一致（`sync.ts:60` `return incomingPurged != null`）。既存 purged に背後の日時を持った purged 再 push が勝つと `purged_at` が後退し、サーバー sweep の retention 起点がずれる。復活は起き得ない（purged_at は non-null のまま）が、「purged は最終・単調」不変条件の綻びで、monotonic 化は 1 行修正 + テスト 1 本で済む | `apps/backend/src/sync.ts`                                                |
| F4  | サーバー `retentionForUser` が `retentionDays` を丸めず、クライアント `sanitizeRetentionDays` の `Math.round` と打ち切り時刻が最大半日ずれる（MEDIUM #2） | self-review の low 指摘と同一。現コード `sync.ts:575` は `Number(...)` の生値（7.7 日を保持）で、共有設定を両側で異なる解釈する。`Math.round` を 1 行足して揃える                                                                                                                                                                   | `apps/backend/src/sync.ts` ↔ `apps/desktop/src/main/db/settings-model.ts` |

## WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
|     | （該当なし）     |                  |                  |

## DISMISSED

| #   | Reviewer finding                                                                                                        | Dismissal reason                                                                                                                                                                                                                                                                                    | Category                          |
| --- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| F2  | サーバー `changes` テーブルが purge 分も無尽蔵に伸び、`sweepPurgedRows` で掃除しない（HIGH #2）                         | `changes` は pull 用の変更ログで全エンティティ分が累積する既存設計であり Phase 1 起因ではない。削除すると `since` カーソルが遅れている端末への tombstone 配信が途切れるため提案の修正は pull プロトコルを壊しかねない（Design 逸脱）。カーソル追跡型の pruning は計画外                             | context-aware-safe / out-of-scope |
| F3  | クライアント sweep は `deleted_at`、サーバー sweep は `purged_at` で retention 判定し「不一致」（MEDIUM #1）            | 2 段ライフサイクルが計画の設計そのもの: クライアント sweep は「ゴミ箱→purge 化」、サーバー sweep は「purged→物理削除」。サーバーが purge 起点 + own retention で遅延物理削除するのは Critical Fork 1 の意図（マーカー方式の非目標: 即時解放なし）                                                   | context-aware-safe                |
| F5  | pull ループ途中で fetch 失敗すると適用済みページを再適用し broadcast が再発火（MEDIUM #3）                              | reviewer 自身も「LWW 冪等で正しい」と結論。カーソルは成功時にのみ進み、失敗時は次回最初から冪等再適用。同旨を self-review の info にも記録済み                                                                                                                                                      | context-aware-safe                |
| F6  | `purgeNote` が `note_fts` を消さず、検索に purged ノートが残る恐れ（MEDIUM #4）                                         | 実コード検証で false positive。`searchNotes` は FTS / LIKE 両経路とも `deleted_at IS NULL` で除外し、`purgeNote` は `deleted_at IS NOT NULL` を要求して `deleted_at` を変えないため、ローカルの不変条件「purged ⟹ deleted」により検索に現れない。リモートの purged 行は `applyRemoteRow` が物理削除 | false-positive                    |
| F7  | 他端末で purge 済みでも未同期の端末がゴミ箱から復元でき、次回 pull で消える（LOW #1）                                   | purged-wins の保証は崩れず復元は最終的に拒否されて収束する。一瞬の表示は UX 上の見た目問題に留まり、toast の追加は Phase 1 スコープ外                                                                                                                                                               | out-of-scope                      |
| F8  | クライアント `sweepOrphanNoteTags` の条件がサーバーの note_tags 掃除（`purged_at IS NOT NULL` を含む）と異なる（LOW #2) | クライアントでは個別 purged の note_tag は到着時に `applyRemoteRow` が物理削除するため残らない（UI で個別 purge も無い）。サーバー側の追加条件は retention ベースの収納ハイジーンで、両側とも安全な上位集合                                                                                         | context-aware-safe                |
| F9  | 契約型の folder / tag / settings にも `purged_at` があり「実装が無いのに誤解を招く」（LOW #3）                          | plan が全 row 型へ付与を方針決定済み（optional フィールドでサーバーも送らないため無害・前方互換）。「reserved」コメント追加は任意の polish                                                                                                                                                          | style-preference                  |
| F10 | `purged_at` にインデックスがなくサーバー `sweepPurgedRows` が毎回 full scan（LOW #4）                                   | 個人ノートアプリの規模（数千行）で毎日 1 回のスキャンは無視できる。desktop は migration v4 が既コミットで index 追加は v5 追加の churn を伴う。規模が出た時点で追加でよい                                                                                                                           | context-aware-safe                |
| C1  | `sweepExpiredTrash` が settings からの `retentionDays` を読む経路（`main/index.ts` の起動配線）がテスト無し             | sweep 本体は `repositories.test.ts`（既定 30 日 / 上書き 365 日）で検証済み。起動配線は式 1 行で、E2E ハーネス不在の制約内では妥当                                                                                                                                                                  | out-of-scope                      |
| C2  | サーバーが purged 済みなのにローカルが知らない時点の復元レースのテスト無し                                              | サーバー側の拒否は `sync.db.test.ts`（purged push→ledger→再 push 拒否）で担保。client×server 統合テストは HTTP ハーネス欠如で未整備（`docs/tech-debt/2026-10-08-backend-http-sync-test-harness.md`）                                                                                                | out-of-scope                      |
| C3  | `applyRemoteRow` が note 生還のままの purged note_tag を扱う統合テスト無し                                              | 既存テスト「purged リンク到着で note_tag を物理削除」が該当経路をカバー。plan の単体カバレッジは成立                                                                                                                                                                                                | already-addressed                 |
| C4  | client+server 貫通の purge→pull→物理削除の統合テスト無し                                                                | HTTP/auth 統合ハーネス欠如は既知の tech-debt（`2026-10-08-backend-http-sync-test-harness.md`）に記録済み。DB レベル契約テストで主要経路は検証                                                                                                                                                       | out-of-scope                      |
| C5  | Storybook の `Header.stories.tsx` 3 失敗が残る                                                                          | 既知 baseline（`docs/tech-debt/2026-09-26-note-tags.md`、test report 参照）。本 PR 起因ではない                                                                                                                                                                                                     | already-addressed                 |
