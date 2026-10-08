# Verify report: phase1 trash/restore/sync-fixes

- Date: 2026-10-08
- Plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`
- Verifier: Big Pickle (inline, dispatch-failure fallback)
- Scope: `feat/phase1-trash-restore-sync-fixes` vs base `5c66748`（27 files, +1885/−49）
- Evidence: `docs/evidence/verify-2026-10-08-084730.log`

## Spec compliance

| Acceptance criterion                                                                                  | Status   | Evidence                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `changes` が 1000 件を超えるバックログを、複数回の pull で欠落なく適用できる（12xx 件 → 2 回の pull） | verified | `sync-engine.ts:227-250` の `MAX_PULL_PAGES=100` ループ + `nextSeq <= since` break ガード。`sync-engine.test.ts` に 999/1000/1001 件のページング unit 有り                                                                                            |
| push が `META_SERVER_SEQ` を進めない                                                                  | verified | `pushInternal` からカーソル更新を除去（`sync-engine.ts` コメント明記）。unit テスト有り                                                                                                                                                               |
| `trash:list` が「削除済みかつ purged でない」だけ返す                                                 | verified | `listTrashedNotes`: `deleted_at IS NOT NULL AND purged_at IS NULL`。`repositories.test.ts` 有り                                                                                                                                                       |
| 復元で `deleted_at` NULL → 通常一覧に戻り他端末へ伝搬                                                 | verified | `restoreNote`（`deleted_at=NULL` + `enqueueChange`）。repo / sync テスト有り                                                                                                                                                                          |
| 完全削除で `purged_at` 立ち、一覧から消え、他端末へ伝搬                                               | verified | `purgeNote` + `applyRemoteRow` purged 物理削除 + backend 受領。`sync.db.test.ts` roundtrip 有り                                                                                                                                                       |
| サーバーで purged 保存・retention 後 `scheduled` 物理削除・再 push 拒否                               | verified | `pushChanges` ledger ガード / `upsertPurged` / `sweepPurgedRows` / `index.ts` `scheduled` / `wrangler.toml` cron。`sync.db.test.ts` 8 件 + `schema.drift.test.ts` green                                                                               |
| purge した note_tags が孤児化しない。既存孤児行も掃除                                                 | verified | `purgeNote` 全 note_tags purged、`sweepOrphanNoteTags`（client）、`sweepPurgedRows` の note_tags 掃除（server、同一セマンティクス）                                                                                                                   |
| retention 既定 30 日、`trash.retentionDays` 優先                                                      | verified | client `DEFAULT_TRASH_RETENTION_DAYS=30` + `getStoredSettings`、server `retentionForUser`。上書きテスト有り（repo / sweep）                                                                                                                           |
| ゴミ箱タブ一覧・復元・完全削除・空にするが UI から可能（story）                                       | verified | `TrashList.stories.tsx` 6 story + `NoteSidebar.stories.tsx` 追加 story が全て pass（storybook project 22 pass / 既知 3 fail のみ）                                                                                                                    |
| `pnpm run lint` / `typecheck` / `test` / `format:check` green（storybook 既知失敗除く）               | partial  | lint 0/0、typecheck 4/4、test backend 90 + desktop 89 + contract green。`format:check` は 5 件残るが全て base `5c66748` に既存の baseline failure（`useCodeMirror.ts` + slash-command PR の旧 docs 4 件）で phase1 差分由来ではないことを実測確認済み |

## Static analysis

| Command                          | Result | Notes                                                                                                      |
| -------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh` | pass   | lint 4/4（0 warn/0 err）、typecheck 4/4（FULL TURBO）。出力は `docs/evidence/verify-2026-10-08-084730.log` |
| `pnpm run lint`                  | pass   | backend / desktop / sync-contract / keymap すべて 0 warnings, 0 errors                                     |
| `pnpm run typecheck`             | pass   | 全 package green（`backend` は `tsconfig.scripts.json` も含む）                                            |
| `pnpm run format:check`          | 部分的 | 残り 5 件は baseline（base commit で同文件が失敗することを実測）。phase1 関連ファイルは全て green          |

## Documentation drift

| Doc / contract                                                                            | In sync? | Notes                                                             |
| ----------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------- |
| `packages/sync-contract/src/sync-types.ts`                                                | ✅       | `purged_at` フィールド + 日本語コメント追加済み（5 row 型すべて） |
| `docs/plans/active/2026-10-08-...md`                                                      | ✅       | Progress checklist を全 slice 完了に更新                          |
| デスクトップ/サーバー DB スキーマドキュメント（drizzle コメント・DDL コメント）           | ✅       | `purged` ledger と `purged_at` の意図をコメント化                 |
| `README.md`（機能一覧・Non-goals にゴミ箱・完全削除）                                     | ❌ drift | 追記なし。`/sync-docs` で対応予定                                 |
| `docs/architecture/data-model.md`（`purged_at` とゴミ箱データフロー、retention 物理削除） | ❌ drift | 未更新。`/sync-docs` で対応予定                                   |
| `docs/tech-debt/2026-09-26-note-tags.md`（pull 窓 LIMIT 1000 / 孤児 note_tags の 2 件）   | ❌ drift | 本 phase1 で解決済み。`/sync-docs` で解決報告へ更新予定           |

## Observational checks

- ゴミ箱 UI の操作は headless 環境のため実アプリでの walkthrough は未実施。代替として Storybook の `TrashList` 6 story（空状態・一覧・復元・完全削除・空にする・削除日時表示）と `NoteSidebar` の trash タブ story を pass 済み。
- サーバー `scheduled` cron は実 dispatch 未実施。`sweepPurgedRows` を `now` 注入で直接検証済み（同期の契約テストで代替）。

## Coverage gaps

- backend の HTTP/auth 統合テストハーネスが無い（purged の wire ラウンドトリップは DB レベル契約テストで担保）。→ self-review tech-debt に記録済み
- 実 Turso DB への `ALTER TABLE ADD COLUMN` 適用はローカル `:memory:` + drift test で検証済みだが、実 DB への反映はデプロイ時に確認が必要
- `format:check` の baseline 5 件は本 PR スコープ外（別途修正候補として tech-debt 適）

## Verdict

- Verified: acceptance criteria 9/10（format:check の baseline を除く）
- Partially verified: acceptance 10 項目目 — `format:check` の 5 件は pre-existing baseline のため「green」にできない（phase1 起因ではない事実を evidence に記載）
- Not verified: 実 Turso への migration 適用、実 UI walkthrough、HTTP 統合テスト

## Cycle 2 addendum（cross-review 修正後 再検証、2026-10-08）

- 追加コミット `63a9022 fix(sync): make purged_at monotonic and round server retention` に対し:
  - `pnpm run lint` / `pnpm --filter @note-app/backend lint`・`typecheck`: 0 warning / 0 error
  - backend テスト: 95 件全 pass（新規 +5: lwwOursWins 単調性 3 件、purged 再 push 単調 1 件、小数 retention 丸め 1 件）
  - `format:check`: 失敗 5 件は cycle 1 と同一の pre-existing baseline（useCodeMirror.ts + slash-command PR の旧 docs 4 件）。修正コミット自体は oxfmt 済み
- AC 判定への影響なし（implementation 詳細の変更であり、AC 9/10 verified のまま）
