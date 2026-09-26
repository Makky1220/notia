# Self-review report: note tags (S1–S6)

- Date: 2026-09-26
- Plan: `docs/plans/active/2026-09-26-note-tags.md`
- Reviewer: implementation driver (inline; `implementer` dispatch unavailable in this runtime)
- Scope: `git diff 9a6c768..HEAD` — diff quality only (no spec-compliance, coverage, or doc-drift verdicts)

## Evidence reviewed

- Full diff: 30 files, +2355 / −56 (`git diff --stat 9a6c768..HEAD`)
- All 8 slice commits `a8d66ca..5e25a9d`
- Targeted reads: `src/main/index.ts` (IPC block), `src/main/db/repositories.ts` (tag section),
  `src/main/db/schema.ts` (v3 migration), `src/renderer/src/App.tsx` (tag wiring),
  `src/renderer/src/components/layout/TagList/TagList.tsx` (new component)
- Grep sweep of the diff for `console.*`, `TODO/FIXME/XXX/HACK`, and secret-like tokens → no hits
- `pnpm run test` at review time: 10 files / 119 tests green
- `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck` green; `./scripts/run-verify.sh` green
  (evidence `docs/evidence/verify-2026-09-26-010702.log`)

## Findings

| Severity | Area                          | Finding                                                                                                                                                                                                                                                     | Evidence                                                                                                                             | Recommendation                                                                                                                                                                                                                                                                                 |
| -------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HIGH     | null-safety / maintainability | `renameTag` had no duplicate-name check while `tags` has no unique index on `name`, so renaming a tag onto a live tag's name silently produced two tags differing only by id — divergent note sets, and `createTag` then returns an arbitrary one           | `src/main/db/repositories.ts` renameTag (pre-fix) vs `createTag`'s `ORDER BY created_at LIMIT 1`; schema v3 declares no unique index | **Fixed in this review.** `renameTag` now returns `null` on a live-name conflict; 2 regression tests added (`refuses to rename a tag onto another live tag name`, `allows renaming a tag to a name only a soft-deleted tag still holds`). Residual sync-origin collision recorded as tech debt |
| MEDIUM   | exception-handling            | `tags:rename` / `tags:delete` call `notifyLocalChange()` even when the mutation was a no-op (missing id, or now a name conflict), scheduling a pointless sync push                                                                                          | `src/main/index.ts:130-141`                                                                                                          | Left as-is: harmless, and the existing `notes:*` handlers use the same unconditional pattern. Matching surrounding style beats a local optimization                                                                                                                                            |
| MEDIUM   | maintainability               | `renameTag` returns `null` for both "tag gone" and "name taken", so the renderer cannot distinguish them; `TagList` closes the rename input regardless and only a generic `Failed to rename tag` flash remains                                              | `src/main/db/repositories.ts` renameTag; `App.tsx` `handleRenameTag`; `TagList.tsx` `handleRenameSubmit`                             | Follow-up: return a typed reason and keep the input open on conflict. Not worth expanding the IPC surface in v1                                                                                                                                                                                |
| LOW      | null-safety                   | Tag IPC handlers trust the renderer's argument types (`name: string`); a non-string from a compromised renderer reaches `normalizeTagName` and throws inside `ipcMain.handle`                                                                               | `src/main/index.ts` `tags:create` / `tags:rename` (`name ?? ''` guards null but not type)                                            | Accepted. The renderer is the only caller and is typechecked; the throw surfaces as a rejected promise, which `App.tsx` already catches. The notes IPC has the same shape                                                                                                                      |
| LOW      | naming                        | Plan's channel count was stated as "7 → 8" while the accurate count is 6 → 7 tag handler channels (8 preload methods including the listener)                                                                                                                | Plan Deviations section                                                                                                              | **Fixed in this review**                                                                                                                                                                                                                                                                       |
| LOW      | maintainability               | `App.tsx` holds the tag-filter orchestration (IPC call, selection state, stale-response guard) although the plan's risk table asked for extraction into `TagList` + pure functions; `TagList` stays presentational so its stories need no `window.api` mock | Plan Risks table vs `App.tsx`; deviation recorded in the plan                                                                        | Accepted trade-off, recorded as a deviation                                                                                                                                                                                                                                                    |
| LOW      | unnecessary-change            | `docs/plans/archive/.../2026-09-23-sqlite-turso-sync.md` shows as a 0-line change (pure move) on this branch                                                                                                                                                | `git diff --stat`                                                                                                                    | Intended: the stale plan is archived on this branch rather than on already-merged `main`                                                                                                                                                                                                       |

No CRITICAL findings. No secrets, no leftover debug code, no commented-out blocks, no stray files
(`git status` clean apart from the in-flight review edits).

## Positive notes

- Every SQL statement in the new repository code is parameterized; no string interpolation of user input.
- Server-side tag handling is scoped by `user_id` on push and pull, and unknown entities now fail loudly
  (`UnknownEntityError` → 400) instead of being silently dropped — a pre-existing data-loss hazard closed.
- The renderer guards the tag paths properly: blank names short-circuit, rejected promises surface via
  `flashStatus`, `onSyncTagsChanged` returns its unsubscribe for cleanup, and a request-id ref discards
  stale filter responses instead of an effect-local `cancelled` flag (reusable from the tag-assignment path).
- `TagList` is accessible without extra deps: `role="button"`, `tabIndex`, `aria-pressed`, Enter/Space handling,
  and `aria-label`s on the icon-only controls. It reuses existing theme tokens only — `app-success` was
  verified to exist in all 9 themes and is already used by `TreeItem`, so no new color tokens were introduced.
- The subagent's claimed pre-existing storybook failures were independently reproduced with all S6 work
  stashed, so the red is not attributable to this branch.

## Tech debt identified

| Debt item                                                           | Impact                                                              | Why deferred                                                                           | Trigger to pay down                                   | Related plan/report                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------- |
| Sync-origin same-name tags (no unique index; LWW is id-keyed)       | Two same-named tags; note assignment appears to "leak" between them | Needs a naming-collision policy decision (merge / reject / alias); out of scope for v1 | Decide the policy, then consider a unique index       | `docs/tech-debt/2026-09-26-note-tags.md` |
| `Header.stories.tsx` 3 stories red on the storybook project         | `--project storybook` is red (3/86)                                 | Pre-existing on base `9a6c768`; CI does not run storybook                              | Fix when touching `Header`, then gate storybook in CI | `docs/tech-debt/2026-09-26-note-tags.md` |
| No connected `play()` flow story for tag CRUD → filter → assign     | Cross-component tag regressions are not covered                     | `App` has no story; needs a stateful wrapper and `window.api` mocks                    | Renderer E2E, or when `App` gains a story             | `docs/tech-debt/2026-09-26-note-tags.md` |
| `changes LIMIT 1000` pull window and `note_tags` orphan-row cleanup | Pull can miss changes in bulk; orphan rows accumulate               | Called out of scope in the plan's Risks / Rollout sections                             | File a separate issue (needs approval)                | `docs/tech-debt/2026-09-26-note-tags.md` |

All rows are recorded in `docs/tech-debt/2026-09-26-note-tags.md`.

## Addendum: post-cross-review changes (cycle 2)

Cross-model review (opencode → opencode, `nemotron-3-ultra-free`) returned 9 findings; 2 were confirmed real
and fixed in `9cc8274`, 5 dismissed, 2 recorded as open by decision. Full triage:
`docs/reports/cross-review-triage-note-tags.md`.

| Severity | Area                              | Finding                                                                                                                                                                                                                                                                                                                                         | Disposition                                                                                                                                                                |
| -------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HIGH     | exception-handling / availability | `applyChanges` called `applyRemoteRow` unguarded; the `never`-typed throw on an unknown entity escaped to `sync()`'s catch, so `META_SERVER_SEQ` never advanced and the same change was re-pulled forever (with `pushInternal` never reached). Reachable whenever a newer Worker ships first — which the plan's Rollout section makes mandatory | **Fixed.** `SYNC_ENTITIES` + `isSyncEntity()` guard; `SyncEntity` is now derived from the array so the compile-time exhaustiveness check and the runtime list cannot drift |
| MEDIUM   | maintainability / correctness     | `sync:tags-changed` carried no note ids for `tag` rows, so a remote rename or delete left the open note's chips stale while the sidebar already showed the new name                                                                                                                                                                             | **Fixed.** New `listNoteIdsByTag()` resolves the affected notes when a `tag` row is applied                                                                                |
| MEDIUM   | maintainability                   | `listNoteIdsByTag` deliberately includes tombstoned links                                                                                                                                                                                                                                                                                       | Accepted: a tombstoned link still means the chip must lose the tag. Commented to prevent a future "optimization" from breaking it                                          |
| LOW      | readability                       | `isSyncEntity` is a runtime check on a value typed as `SyncEntity`, so a reader may wonder why it is needed                                                                                                                                                                                                                                     | Accepted and documented at the definition; the comment names the deploy-order scenario                                                                                     |

Re-verified after the fixes: `run-verify.sh` and `run-test.sh` both green, 121 tests (up from 119),
`format:check` / `lint` / `typecheck` clean.

## Recommendation

- Merge: **yes.** Both reviews' blocking findings are implemented, tested, and green
  (`renameTag` conflict rejection in this review; the unknown-entity stall and the stale tag chips in
  the cross-review addendum).
- Follow-ups:
  1. Decide the same-name-tag collision policy for sync (merge / reject / alias), then consider a
     `UNIQUE(name COLLATE NOCASE)` index in a v4 migration. Needs a product decision.
  2. Typed failure reason for `renameTag` so the UI can keep the rename input open (MEDIUM above).
  3. File the `LIMIT 1000` follow-up issue once outward-facing changes are approved.
  4. Fix `Header.stories.tsx` and promote the storybook project to a CI gate.
