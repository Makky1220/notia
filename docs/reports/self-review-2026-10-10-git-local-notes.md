# Self-review report: git-managed local vault migration (M1–M4)

- Date: 2026-10-10
- Plan: `docs/plans/active/2026-10-09-git-local-notes.md`
- Reviewer: Big Pickle (opencode)
- Scope: `feat/migrate-local` branch diff `5711b5b..HEAD` — 74 files, +6720/−7800 (vault layer, save-path switch, git autosave, cloud removal, dead-code sweep, docs)

## Evidence reviewed

- `apps/desktop/src/main/vault/`: `git.ts`, `vault-store.ts`, `vault-service.ts`, `vault-import.ts`, `vault-repository.ts` (saveNoteContent/createTag/deleteFolder/getOrCreateDailyNote), `frontmatter.ts`, `watcher.ts`, `migrate.ts`
- `apps/desktop/src/main/db/`: `schema.ts` (v4→v6 diff), `repositories.ts` (slice-14 read-only cleanup), `settings-model.ts`
- `apps/desktop/src/main/index.ts` (full IPC rewiring), `import-export.ts`
- `apps/desktop/src/preload/index.ts` bridge; `renderer/src/App.tsx` vault overlay + `handleVaultChanged`
- `scripts/secret-scan.sh --range 5711b5b..HEAD` (clean); grep for hardcoded credentials, debugger, TODO/FIXME leftovers
- Confirmed no removed-symbol references remain outside `repositories.test.ts`; all retained read APIs have non-test callers

## Findings

| Severity | Area               | Finding                                                                                                                                                                                                                                                                                                                                       | Evidence                                       | Recommendation                                                                                   |
| -------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| LOW      | null-safety        | `daily:get-or-create` accepts an unvalidated `date` string from the renderer and interpolates it into `daily/<date>.md`. It cannot escape the vault (`resolveWithinVault` rejects `..` and absolute paths) and `listDailyNotes` filters by `^\d{4}-\d{2}-\d{2}$`, so impact is bounded — but a date containing `/` would create nested paths. | `index.ts:157-168`; `vault-repository.ts:1031` | Validate `day` with `/^\d{4}-\d{2}-\d{2}$/` in the IPC handler and reject otherwise.             |
| LOW      | exception-handling | `vault:choose` persists the new `vault.path` to settings **before** `vaultService.open()` succeeds. If `open()` rejects (e.g. unwritable/missing root), the bad path is saved and retried on every launch.                                                                                                                                    | `index.ts:185-186`                             | Reorder: `open(path)` first, then `storeSettings` only on success (or clear setting on failure). |

No CRITICAL / HIGH / MEDIUM findings.

## Positive notes

- Path safety is consistently enforced: `resolveWithinVault` is the single gate (empty/absolute/`..`/escape all rejected) and is used by every fs operation.
- `git.ts` never builds a shell string — all args go through `execFile` as arrays; identity fallback is scoped to a regex-match of git's "who are you" error; `ensureRepo` leaves existing repos untouched.
- Auto-commit and rebuild concurrency are coalesced (`activeCommit`/`commitQueued`, `activeRebuild`/`rebuildQueued`) — overlapping runs never double-execute.
- Trash semantics transitioned correctly to the vault model: soft delete = frontmatter `deleted`, purge = physical file+row delete, no `purged_at` resurrection.
- `repositories.ts` slice-14 cleanup is coherent: the file is now a read-only index layer; every removed mutator has a `vault-repository.ts` counterpart, and every retained export still has a caller (verified by grep, incl. preload/renderer usage).
- Atomic writes (temp file + rename), watcher echo suppression (`pause()`, `.git` exclusions), and idempotent migration (frontmatter `id` set) are all in place.
- No debug code in the new layers (single `console.log` in `vault-service.ts` is an intentional auto-commit status line); secret scan and credential grep are clean.

## Tech debt identified

| Debt item                                                                                                       | Impact                                                            | Why deferred                                                      | Trigger to pay down                                                   | Related plan/report             |
| --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------- |
| Incremental (mtime-based) indexing is future work; every watcher event triggers a full `rebuildVaultIndex` scan | Slower index refresh on very large vaults                         | v1 simplicity, full scan is correct and tests pass                | Larger vaults measured to be slow; plan comment `vault-service.ts:13` | `2026-10-09-git-local-notes.md` |
| `daily:get-or-create` IPC lacks date-format validation                                                          | Malformed renderer input could create nested files under `daily/` | Low impact; path is vault-bounded and daily list filters strictly | When daily UI adds arbitrary date entry paths                         | see finding above               |

_(No rows above are new debts beyond the already-recorded plan scope; appended to report for traceability.)_

## Recommendation

- Merge: **merge** (no blocking findings)
- Follow-ups: apply both LOW defensive fixes (validate daily date in `index.ts`; persist `vault.path` only after successful `open()`).
