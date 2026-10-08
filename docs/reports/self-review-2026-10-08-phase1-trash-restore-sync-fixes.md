# Self-review report: phase1 trash/restore/sync-fixes

- Date: 2026-10-08
- Plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`
- Reviewer: Big Pickle (inline, dispatch-failure fallback)
- Scope: `feat/phase1-trash-restore-sync-fixes` vs base `5c66748` — 27 files, +1885/−49

## Evidence reviewed

- `git diff 5c66748...HEAD` full diff (all 6 slices, 9 commits)
- Targeted reads: `apps/desktop/src/main/db/repositories.ts`, `sync/sync-store.ts`,
  `sync/sync-engine.ts`, `main/index.ts`, `preload/index.{ts,d.ts}`,
  `renderer/src/App.tsx`, `NoteSidebar/NoteSidebar.tsx`, `TrashList/TrashList.tsx`,
  `apps/backend/src/sync.ts`, `schema.ts`, `db/schema.ts`, `index.ts`, `wrangler.toml`
- Grep for `console.` / `TODO` / `FIXME` / `XXX` / `debugger` / `HACK` across the diff
- This review covers diff quality only. Spec compliance, tests, and docs drift are deferred
  to `/verify` and `/test`.

## Findings

<!-- Area recommended values: naming, readability, unnecessary-change, typo,
     null-safety, debug-code, secrets, exception-handling, security, maintainability -->

| Severity | Area               | Finding                                                                                                                                                                                                                                                             | Evidence                                                                                                                                         | Recommendation                                                                                                                |
| -------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| low      | maintainability    | サーバー `retentionForUser` は `trash.retentionDays` を丸めず、デスクトップ `settings-model.sanitizeRetentionDays` は整数に丸める。同期で共有される設定値なのに打ち切り時刻の算出が両側でわずかにずれる                                                             | `apps/backend/src/sync.ts:retentionForUser`（`Number(...)` をそのまま使用）と `apps/desktop/src/main/db/settings-model.ts`（`Math.round`）を対比 | サーバー側も `Math.round` で揃える、または retentionDays は整数のみ許容と明記。Phase 2 の設定 UI は整数保存のため実害は小さい |
| low      | maintainability    | 計画の Test plan が「backend `sync.test.ts`（HTTP 経由）で purged ラウンドトリップ」を挙げていたが、既存の `sync.test.ts` は `lwwOursWins` の unit のみで HTTP/auth ハーネスが存在しないため、`sync.db.test.ts` の real-SQL 契約テストで同等の roundtrip を担保した | `sync.db.test.ts` の purge/sweep 8 テスト（push→保存→pull→ledger→再 push 拒否→物理削除）                                                         | HTTP ハーネスの追加は別 issue 化（tech-debt 参照）。DB レベル契約テストを真実源とし、verify ではこの計画逸脱を明示する        |
| info     | exception-handling | `pullInternal` のループ途中で fetch 失敗すると例外が伝播し `META_SERVER_SEQ` は更新されない。次回 pull でページ 1 を再適用するが LWW 冪等のため取りこぼしは無い                                                                                                     | `apps/desktop/src/main/sync/sync-engine.ts:pullInternal`                                                                                         | 対応不要（想定動作）。ページ 1 適用分の broadcast がスキップされるのは次回同期で補われる                                      |
| info     | null-safety        | 起動時 `sweepExpiredTrash` は既存の他の repo 呼び出しと同様 try/catch なし。DB 例外だと `app.whenReady` が落ちるが、既存パターンと同等でリスクは低い                                                                                                                | `apps/desktop/src/main/index.ts` の起動時 sweep                                                                                                  | 対応不要。将来 DB エラー耐性を上げる際にまとめて対処                                                                          |

## Positive notes

- 文脈コメント（purged 優先ルール、ledger、pull ループ、`META_SERVER_SEQ` を進めない理由）が「なぜ」を説明しており grep 可能な命名と揃っている
- 復活防止が 3 層（LWW purged 優先 → ledger 拒否 → 物理削除後の ledger 残留）で設計されており、`lwwOursWins` / `pushChanges` / `sweepPurgedRows` の役割分担が明確
- note_tags の孤児 sweep 条件がクライアント／サーバーで同一セマンティクス（`purged_at IS NULL` の note 集合に属さない行）に揃っている
- nullable コアシング（`nullable()`）でキー欠落==NULL の境界が保たれ、tombstone 解除の回帰テストが存在
- 差分に debug コード・TODO・secret は無し（grep 検証済み）。console 出力は scheduled の運用ログ 1 件のみ

## Tech debt identified

| Debt item                                                                                        | Impact                                                                                                 | Why deferred                                                                       | Trigger to pay down                                                           | Related plan/report                   |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| backend に HTTP/auth 統合テストハーネスが無く、sync ルータの HTTP ラウンドトリップを検証できない | push/pull の wire 契約（status code、Cookie 認証、エラーレスポンス）が DB レベル契約テストでは拾えない | 既存ハーネスが無く新設コストが高い。本 PR は DB レベル契約テストを真実源として合意 | 認証まわりを触る時、または E2E 基盤導入時に Hono `app.request` ハーネスを新設 | this self-review; plan Test plan 参照 |

_(Any rows added above are also appended to `docs/tech-debt/`.)_

## Recommendation

- Merge: 可（low / info のみ。blocker なし）
- Follow-ups:
  - サーバー `retentionForUser` に整数丸めを揃える（Phase 2 設定 UI と同時で可）
  - backend HTTP 統合テストハーネスの新設（tech-debt 参照）

## Cycle 2 addendum（cross-review 指摘対応後の再レビュー、2026-10-08）

- 追加コミット: `63a9022 fix(sync): make purged_at monotonic and round server retention`（3 files, +64/−2）
- 修正内容: (1) `lwwOursWins` の purged×purged を単調化（`incomingPurged >= existingPurged` のときのみ受領）し、背後の日時を持った再 push で `purged_at` が後退しないように。ルールコメントも追記。(2) サーバー `retentionForUser` に `Math.round` を追加し、クライアント `sanitizeRetentionDays` と打ち切り時刻を一致させた
- レビュー結果: clean-bill。差分はコメント付きの単純な条件式変更で、unit（`sync.test.ts` +3）と DB レベル（`sync.db.test.ts` +2: 再 push 単調性・小数 retention 判別）のテストを追加し全 36 件 green。typecheck / lint も 0 warning
- 残る指摘は cycle 1 と同一（情報提供のみの DEBT / フォローアップ）で新規 finding なし
