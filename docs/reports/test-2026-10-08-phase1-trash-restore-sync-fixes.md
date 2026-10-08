# Test report: phase1 trash/restore/sync-fixes

- Date: 2026-10-08
- Plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`（Test plan 節 参照）
- Tester: Big Pickle (inline, dispatch-failure fallback)
- Scope: 全 slice（1–6）の unit / integration / regression + storybook project
- Evidence: `docs/evidence/test-2026-10-08-phase1-trash-restore-sync-fixes.log`

## Test execution

| Suite / Command                                                   | Tests | Passed | Failed | Skipped | Duration |
| ----------------------------------------------------------------- | ----- | ------ | ------ | ------- | -------- |
| backend（`pnpm --filter @note-app/backend test`）                 | 95    | 95     | 0      | 0       | 668ms    |
| 　└ sync.test.ts（lwwOursWins、purged 単調性）                    | 8     | 8      | 0      | 0       | 1ms      |
| 　└ db/schema.drift.test.ts（DDL vs drizzle）                     | 57    | 57     | 0      | 0       | 9ms      |
| 　└ sync.db.test.ts（実 SQL 契約 + purge/sweep）                  | 28    | 28     | 0      | 0       | 39ms     |
| 　└ auth.test.ts                                                  | 2     | 2      | 0      | 0       | 356ms    |
| desktop unit（`vitest run --project unit`）                       | 89    | 89     | 0      | 0       | 271ms    |
| 　└ repositories.test.ts（trash 一覧/復元/purge/purge-all/sweep） | 35    | 35     | 0      | 0       | —        |
| 　└ sync-store.test.ts（purged 物理削除 / 孤児 sweep）            | 25    | 25     | 0      | 0       | —        |
| 　└ sync-engine.test.ts（pull ループ / push カーソル不変）        | 4     | 4      | 0      | 0       | 82ms     |
| 　└ schema.test.ts（v4 migration）                                | 3     | 3      | 0      | 0       | —        |
| keymap（`pnpm --filter @note-app/keymap test`）                   | 37    | 37     | 0      | 0       | —        |
| storybook project（`vitest --project storybook`）                 | 99    | 96     | 3      | 0       | 5.00s    |

計: unit/integration 221 / 221 pass。storybook は既知 baseline 3 件のみ失敗（下記）。

## Coverage

- Statement / Branch / Function: n/a — カバレッジ gate は未設定（`vitest.config.ts` に coverage 設定なし）
- Notes: purge / restore / 復活防止 / retention の各契約は新規テストで直接カバー。UI 操作の回帰は storybook の interaction story で担保

## Failure analysis

| Test                                                           | Error                                                              | Root cause                                                                                                                                                                               | Proposed fix                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `Header.stories.tsx` > With Tabs / Empty Tabs / Sidebar Closed | `window.getUser is not a function`（AccountMenu の effect 起動時） | **既知 baseline**。storybook に preload bridge の stub が無く Header/AccountMenu が動かない。`docs/tech-debt/2026-09-26-note-tags.md` に記録済みの既知 3 失敗と同定（base でも同一失敗） | 本 PR スコープ外。Header 周辺を触る時に stub 追加 + CI gate 化 |

## Regression checks

| Previously broken behavior                               | Status                       | Evidence                                                                                      |
| -------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------- |
| `changes` LIMIT 1000 の pull 窓でバックログ取りこぼし    | 解決済み（既知 debt を解消） | `sync-engine.test.ts` ページング（999/1000/1001）+ `schema.drift.test.ts` 57 件 green         |
| ノート削除後の孤児 `note_tags`                           | 解決済み                     | `sweepOrphanNoteTags`（desktop）+ `sweepPurgedRows` の note_tags 掃除（server）、テスト green |
| tag CRUD / フォルダ削除 / 検索 / デイリー の従来スイート | regress なし                 | desktop unit 89 + backend 90 + keymap 37 全 pass                                              |
| 既知 storybook 3 失敗                                    | 変化なし（3 のみ）           | storybook 96/99 pass、失敗 3 件は全て Header baseline                                         |

## Test gaps

- backend HTTP/auth 統合ハーネスが無いため、purged の wire ラウンドトリップは DB レベル契約テスト（`sync.db.test.ts` 8 件）で代替。self-review の tech-debt に記録済み
- storybook project は CI gate 外（既知 baseline がある限り昇格不可）
- 実 Turso DB への migration / `scheduled` cron の実 dispatch はデプロイ後に確認（verify report の gap と同一）

## Verdict

- Pass: unit / integration 221 件 + storybook 96 件（新規 TrashList 6 + NoteSidebar 3 含む全て green）
- Fail: storybook 3 件（既知 baseline `Header.stories.tsx`、本 PR 起因ではない）
- Blocked: なし — **PR 作成 gate は満たす**（既知失敗は plan の許容範囲）

## Cycle 2 addendum（cross-review 修正後の再実行、2026-10-08）

- 追加コミット `63a9022 fix(sync): make purged_at monotonic and round server retention` に対する再実行
- backend: 95 件全 pass（新規 +5 — lwwOursWins 単調性 3 件 / purged 再 push 単調 1 件 / 小数 retentionDays 丸め 1 件）
- desktop unit 89 / keymap 37 / storybook 96（baseline 3 のみ）は cycle 1 と同一で regression なし
