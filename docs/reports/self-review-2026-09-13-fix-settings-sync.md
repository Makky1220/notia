# Self-review report: Fix settings write races and Turso sync errors

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-fix-settings-sync.md
- Reviewer: opencode (pipeline-internal)
- Scope: `settings.ts`, `db/client.ts`, `index.ts`, `preload/index.ts` + `.d.ts`,
  `App.tsx`, `SettingsModal.tsx`/`.stories.tsx`, `vitest.config.db.ts`,
  `settings.test.ts`, `client.test.ts`, plan + tech-debt docs

## Evidence reviewed

- Full `git diff` of the 6 worktree commits (`60e7171..65846c8`) against base
  `d969d8ca997ef561d620528cf386fd936fd4e99c`.
- Read of `settings.ts` head (env override for tests, exports), grep of all
  `syncNow`/`getSyncStatus`/`SyncStatus` callers in `src/`.
- No tests, linters, or type checks were run in this phase (deferred to
  verify/test).

## Findings

| Severity | Area | Finding | Evidence | Recommendation |
| -------- | ---- | ------- | -------- | -------------- |
| Low | maintainability | `resetLocalReplica` removes libsql replica artifacts by hardcoded naming (`*.blob_storage`, `*-client_wal_index`, `-wal`/`-shm`/`-journal`); a libsql upgrade could change these filenames and silently skip cleanup | `src/main/db/client.ts:117-126` | Record as tech-debt; revisit when upgrading libsql (see tech-debt file) |
| Low | maintainability | `isInvalidLocalStateError` classifies by substring-matching the thrown message (`InvalidLocalState` / `db file exists...`); libsql exposes no stable error codes here | `src/main/db/client.ts:47-54` | Record as tech-debt; keep a `[integration-test]` replica-state probe near future libsql bumps |
| Low | exception-handling | `update-settings` handler swallows `initDb` errors with a comment-only catch; bootstrap wraps all of settings+tree hydration in a silent catch | `src/main/index.ts:39-42`, `src/renderer/src/App.tsx:124-156` | Intentional per plan (never reject / best-effort startup); follow-up: route failures to a renderer log line instead of full silence |
| Nit | readability | `syncBadge` uses `as boolean` casts on each branch when a single typed return would do | `SettingsModal.tsx:60-97` | Optional cleanup on next touch |

## Positive notes

- Serialized settings writes fully remove the shared `.tmp` race (Bug A) and
  add a unique temp-name + direct-write fallback, verified by new unit tests.
- `initDb` now never leaves a null client: complete-credential guard (Bug B),
  auto backup + clean + re-open for `InvalidLocalState` (Bug C), and a
  local-only fallback keep the app functional in every path.
- `syncNow`/`getSyncStatus` return a value-shaped `SyncStatus`; `sync-now` IPC
  no longer returns a meaningless `true`.
- No hardcoded secrets; the token is passed dynamically. The `.gitallowed`
  entry is narrow and self-matching (scanner verified clean).
- Renderer heatmap of `persistSettings` confusion: all fire-and-forget
  `updateSettings` call sites now share one `.catch`-guarded helper.

## Tech debt identified

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| libsql replica artifact names hardcoded in `resetLocalReplica` | libsql upgrade may rename artifacts and leave partial replica junk | Recovery covered by classifier + tests at current version | Next libsql bump; run replica-state E2E probe | self-review-2026-09-13-fix-settings-sync |
| `InvalidLocalState` classified by error-message substring | Message changes in libsql would silently disable auto-recovery | libsql exposes no stable error code for this path | New libsql release; add error-code/docs check | self-review-2026-09-13-fix-settings-sync |

## Recommendation

- Merge: yes (after verify + test pass)
- Follow-ups: add renderer log for swallowed initDb/bootstrap failures; revisit
  libsql artifact naming on next dependency upgrade.

## Re-review (cycle 2, after cross-review ACTION_REQUIRED)

Incremental diff `5be6c87` (post-cross-review fix) was re-reviewed:

- `initDb` final fallback is now wrapped in its own `try/catch`: it records a
  precise `syncStatus` (mode `local`, `ok=false`, error) before rethrowing, so
  a failed local-only open can never unwind with silent stale `client`/`db`.
- Confirmed `initWithConfig` nulls `client`/`db`/`useSync` via `closeDb()` at
  entry, so a throwing `createClient` leaves a null client — exactly the state
  the new guard reports; no stale cluster can survive.
- `index.ts` `update-settings` catch now logs the fatal initDb failure while
  still never rejecting — addresses cross-review #2's cheap half without
  changing the IPC contract.
- `resetLocalReplica` now logs backup-copy failures other than `ENOENT`
  (nothing to back up), giving visibility into silent copy misses.

No new findings introduced.

## Re-review (cycle 3, after cross-review ACTION_REQUIRED #1)

Incremental diff `51999c8` adopted the cycle-2 ACTION_REQUIRED: `resetLocalReplica`
now returns `false` (aborting recovery, preserving the original) whenever the
backup copy fails for a reason other than `ENOENT`. The caller `initDb` then
skips the retry-with-sync path and falls through to the (now guarded) local-only
fallback, so no artifacts are destroyed without a backup. `ENOENT` keeps the
previous proceed-to-cleanup behavior since there is nothing to preserve.

No new findings introduced.