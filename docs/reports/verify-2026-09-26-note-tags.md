# Verify report: note tags

- Date: 2026-09-26
- Plan: `docs/plans/active/2026-09-26-note-tags.md`
- Branch / HEAD: `feat/note-tags` @ `9cc8274` (updated after cross-review fixes)
- Scope: spec compliance against the plan's Acceptance criteria + documentation drift + static analysis.
  Tests are covered by `/test`; diff quality by `/self-review`.

## Evidence reviewed

- `./scripts/run-verify.sh` → `All verifiers passed.` (raw: `docs/evidence/verify-2026-09-26-012056.log`)
- `./scripts/run-test.sh` → `All verifiers passed.`, 121 tests (raw: `docs/evidence/verify-2026-09-26-012101.log`)
- `pnpm run lint` / `format:check` / `typecheck` / `test` → all green, 121 tests (Unit 101 / Backend 20)
- Prior per-slice verify runs during implementation (`verify-2026-09-26-003649.log` and earlier)
- `git diff --stat 9a6c768..9cc8274` — 35 files

## Acceptance criteria

| #   | Criterion                                                                            | Verdict                             | Evidence                                                                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | タグの作成・改名・削除ができ、削除は tombstone として伝播する                        | **met**                             | `repositories.ts` `createTag` / `renameTag` / `deleteTag` (soft `deleted_at`) + `repositories.test.ts` tag suite; tombstone propagation proven server-side by `backend/src/sync.db.test.ts` "tag / note_tag の tombstone が別端末へ伝搬する"                                                                                 |
| 2   | ノートに複数タグを割り当て・解除でき、`updated_at` 順の LWW で収束する               | **met**                             | `setNoteTags` computes a set diff and enqueues only changed links; `backend/src/sync.db.test.ts` "tag / note_tag でも LWW が（新←古で rejected + 引き戻し）"; client side `shouldApplyRemoteRow` + `applyRemoteRow` covered in `sync-store.test.ts`                                                                          |
| 3   | サイドバーの「タグ」タブで一覧表示・複数選択・OR 結合の絞り込み                      | **met**                             | `NoteSidebar.tsx` third tab (`'tags'`) renders `TagList`; `App.tsx` passes `selectedTagIds` and calls `listNotesByTag`; OR semantics implemented in `listNotesByTag` (SQL `IN` over the id set) and covered by `repositories.test.ts`; story assertions in `NoteSidebar.stories.tsx` ("2 tagged notes")                      |
| 4   | ノートエディタで付与タグを一覧・編集できる                                           | **met**                             | `MarkdownEditor.tsx` chip row with per-chip remove and an `Add tag…` select; wired in `App.tsx` via `setNoteTags` diff; `MarkdownEditor.stories.tsx` updated                                                                                                                                                                 |
| 5   | 2 クライアント間でタグと関連付けが自動同期される（2 entity として）                  | **met (deterministic, not manual)** | `SyncEntity` = `note｜folder｜settings｜tag｜note_tag` (`sync-types.ts:14`, `backend/src/sync.ts:24`); `sync.db.test.ts` push→pull round trip for both entities. **Caveat: no real 2-device E2E was run** (was a plan Non-goal); covered by the server contract tests instead                                                |
| 6   | サーバーが全クエリで `user_id` をスコープする                                        | **met**                             | `backend/src/sync.db.test.ts` "tag / note_tag も user_id で分離される" and "note_tag の複合 id が他ユーザーの行と衝突しても分離される"; `TABLE_BY_ENTITY` queries are parameterized with `user_id`                                                                                                                           |
| 7   | 未知の同期 entity が silent drop されない（明示的 reject）                           | **met**                             | `UnknownEntityError` → HTTP 400; test "未知 entity は silent drop せず明示的に拒否する"; previously-failing silent-drop path in `isValidRow` replaced                                                                                                                                                                        |
| 8   | `tags` / `note_tags` が `user_version = 3` として自動マイグレーション、v2 データ無損 | **met**                             | `schema.test.ts` "creates tags and note_tags when upgrading a v2 database" (builds a v2 DB, migrates, asserts existing rows intact) + "is a no-op on a database already at the current version"; `migrate()` runs in an explicit transaction                                                                                 |
| 9   | `lint` / `format:check` / `typecheck` / `test` が全て通る                            | **met**                             | `run-verify.sh` → `All verifiers passed.`; 119 tests green                                                                                                                                                                                                                                                                   |
| 10  | README・AGENTS.md が新 entity と新コマンドを反映している                             | **met (after S7)**                  | `README.md`: Storage tag-model bullet, new `## Tags` section, Sync entity scope (5 entities), Worker-before-client deploy warning, `Typecheck`/`Test` commands + vitest project note, `TagList` in Architecture. `AGENTS.md`: `typecheck` / `test` added to Development Commands only. New `docs/architecture/data-model.md` |

**Verdict: 10/10 met.** Two criteria (5 and 8) rely on contract tests rather than manual/E2E observation, as
planned — see gaps below.

### Post-cross-review re-verification (cycle 2)

Cross-model review surfaced two real defects, both fixed in `9cc8274` and re-verified above:

- **Unknown sync entity stalled the client permanently.** `applyRemoteRow`'s `never`-typed throw escaped
  `applyChanges`, so `META_SERVER_SEQ` was never advanced and the same change was re-pulled on every retry
  (with pushes never running). Now guarded by `isSyncEntity()` in `applyChanges`. This hardened **AC 5**
  (forward compatibility of the pull path), which no automated test previously covered.
- **Remote tag rename/delete left the open note's chips stale**, because `sync:tags-changed` carried no note
  ids for `tag` rows. Now resolved via `listNoteIdsByTag()`. This strengthened **AC 4** and the sync-refresh
  half of **AC 3**.

Neither change alters an AC from met to partial; both make an already-met criterion more robust.
Triage detail: `docs/reports/cross-review-triage-note-tags.md`.

## Documentation drift

| Area                                 | Finding                                                                                                                         | Status                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md` Sync section             | Claimed 3 entities and omitted the mandatory Worker-first deploy order                                                          | **Fixed in S7**                                                                                                                                       |
| `README.md` / `AGENTS.md` commands   | `typecheck` and `test` were missing from both command lists                                                                     | **Fixed in S7**                                                                                                                                       |
| Plan `Affected areas`                | Stated "preload に 7 メソッド" and left `src/main/index.ts` channels uncounted; actual = 7 channels / 8 preload tag methods     | **Fixed in S7** (Deviations already recorded the change)                                                                                              |
| Plan `Test plan` evidence line       | Placeholder `90 → N`                                                                                                            | **Fixed in S7** (now `90 → 119`, Unit 99 / Backend 20)                                                                                                |
| Plan `Affected areas` Renderer paths | Listed `components/layout/NoteSidebar.tsx`, `TagList.tsx`, `MarkdownEditor.tsx` as flat files; actual are colocated directories | Already captured in the Deviations section for `MarkdownEditor`; accepted as a plan-time estimate                                                     |
| Plan `Assumptions`                   | Claims `PRAGMA foreign_keys = ON` is already enabled; `schema.ts` never sets it and no FK is declared                           | Documented accurately in `data-model.md` instead of repeating the assumption. Plan text left unchanged (Assumptions are a record of pre-work beliefs) |
| Plan Fork 1 / `Test plan` counts     | "5 箇所" server edits, "既存 90 件"                                                                                             | Left as-is: 90 is the correct baseline and 5 was an estimate, not a claim about the result                                                            |
| `docs/architecture/`                 | Was empty (`.gitkeep` only)                                                                                                     | **New** `data-model.md` added, referenced from README                                                                                                 |

## Remaining gaps

- **No real 2-device / 2-account E2E** for tag sync (AC 5). Server contract tests cover the protocol; a
  Turso-backed run needs credentials that are not available in this environment. Plan Non-goal, but it means
  the _client_ sync engine's tag path has no end-to-end observation.
- **No UI walkthrough / screenshots.** The renderer has no unit tests (component behavior is covered by
  Storybook `play()` stories). Tag CRUD, filtering and chip editing were verified by story assertions and
  code review only; nobody has watched the app run.
- **Storybook project is red on `main`** (3 pre-existing `Header.stories.tsx` failures), so the tag stories
  are not covered by a green project-wide signal. Verified pre-existing by stashing all S6 work.
- **`renameTag` refusal is indistinguishable from "tag not found"** in the UI (MEDIUM finding in
  `self-review-2026-09-26-note-tags.md`).
- **Same-name tags remain possible via sync** (no unique index; LWW is id-keyed). Local create/rename paths
  are guarded. Recorded in `docs/tech-debt/2026-09-26-note-tags.md`. Needs a product decision, so it is
  escalated rather than silently deferred.

## Recommendation

- **PASS** — spec-compliant and statically verified. Safe to proceed to `/test` and then `/pr`.
- Deterministic coverage is strong for the sync/data layers; the gaps are observational (E2E, screenshots)
  and were explicitly out of plan scope.
