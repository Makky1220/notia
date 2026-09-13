# Verify report: Fix settings write races and Turso sync errors

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-fix-settings-sync.md
- Verifier: opencode `verify` skill (pipeline-internal)
- Scope: worktree `fix/settings-sync-errors` vs base `d969d8ca997ef561d620528cf386fd936fd4e99c`
- Evidence: `docs/evidence/verify-2026-09-13-063503.log`

## Spec compliance

| Acceptance criterion | Status | Evidence |
| -------------------- | ------ | -------- |
| Concurrent `updateSettings` never produce a `.tmp` rename error; final file valid and merges all fields | verified | `settings.ts` `serializeWrite` queue + unique temp names + direct-write fallback; `settings.test.ts` (25 concurrent updates + parallel field merges) — no `.tmp` leftovers, no lost fields |
| With URL and no token the app stays local-only, never issues a sync pull (no 401), null client impossible | verified (logic + unit) | `isSyncConfigComplete` gates `syncUrl`/`authToken` on URL + token + `libsql://`; `client.test.ts` boundary cases; `initDb` fallback always opens a local-only client. Runtime 401 absence requires packaged-app E2E — not run here (observation-only gap) |
| `InvalidLocalState` on open triggers automatic backup + reset + re-open | verified (unit + code walkthrough) | `initDb` catches, `resetLocalReplica` (backup copy + artifact removal), retry `initWithConfig`, `recovered` status set; classifier unit-tested. Real-replica E2E not run (would touch user data dir) |
| `update-settings` IPC never rejects; sync status queryable + displayed; manual "Sync now" reports results | verified (code + types) | handler returns `next` after guarded `initDb`; `get-sync-status` handler; `sync-now` returns `SyncStatus`; preload + `index.d.ts` types updated; SettingsModal badge + Sync now button wired in `App.tsx`. UI render not browser-smoke-tested (deferred to /test/observation) |
| Existing repo/importer tests still pass; new settings + client tests pass | verified | `pnpm exec vitest run -c vitest.config.db.ts` → 4 files, 12 tests passed (deferred behavioral run is also covered in /test report) |

## Static analysis

| Command | Result | Notes |
| ------- | ------ | ----- |
| `./scripts/run-static-verify.sh` (typescript scope) | pass | `oxlint` clean except pre-existing warning `no-useless-catch` in `src/main/db/migrate.ts:71` (untouched file); `tsc --noEmit` passes for all TS projects |

## Documentation drift

| Doc / contract | In sync? | Notes |
| -------------- | -------- | ----- |
| `src/preload/index.d.ts` (`syncNow` → `Promise<SyncStatus>`, new `getSyncStatus`) | yes | Sets the renderer contract; `App.tsx` / `SettingsModal.tsx` / stories updated to match |
| `docs/plans/active/2026-09-13-drizzle-turso-migration.md` (`syncInterval: 60`, `url + syncUrl + authToken`) | yes | Final config matches plan; `syncInterval` kept at 60s |
| `docs/plans/active/2026-09-13-fix-settings-sync.md` | yes | Checklist + acceptance criteria marked done with work evidence section |
| `docs/tech-debt/2026-08-25-settings-json-store.md` | yes | First row marked resolved (settings unit tests now exist) |
| `docs/reports/` / `docs/tech-debt/` additions | yes | self-review report + libsql replica recovery tech-debt added |
| User-facing docs (README etc.) | yes | No README/user doc references these internals; no drift found |

## Observational checks

- Persisted-path isolation for tests via `XDG_CONFIG_HOME` confirmed against `resolveConfigBaseDir` in `settings.ts` (`process.env.XDG_CONFIG_HOME || ~/.config`).
- Token is passed through to libsql dynamically from settings; no hardcoded secrets in the diff (secret-scan hook verified clean after the `.gitallowed` false-positive entry).
- No stray temp files left in the worktree (`git status` clean after commits).

## Coverage gaps

- Packaged-app E2E for (a) 401-free behavior with URL-but-no-token and (b) real InvalidLocalState auto-recovery was not executed (requires running the app against the real Turso DB / user data dir). Code paths are unit-tested; runtime is observation-only.
- SettingsModal appearance (status badge, "Sync now" enable/disable) not browser-rendered; only storybook args type-checked.

## Verdict

- Verified: all acceptance criteria via unit tests + static analysis + code walkthrough
- Partially verified: real-Turso runtime recovery and UI rendering (unit + types only)
- Not verified: nothing blocking

## Re-run (cycle 2, after cross-review ACTION_REQUIRED fix `5be6c87`)

- `./scripts/run-static-verify.sh` → pass (oxlint clean except pre-existing
  `migrate.ts` warning; `tsc --noEmit` all projects pass). Evidence:
  `docs/evidence/verify-2026-09-13-064529.log`.
- `./scripts/run-test.sh` → 4 files / 12 tests passed.
- Cross-review finding #1 (unprotected final fallback in `initDb`) is resolved;
  status recording + rethrow verified. Re-triage of that finding = addressed.

## Re-run (cycle 3, after cross-review ACTION_REQUIRED `51999c8`)

- `./scripts/run-static-verify.sh` → pass (oxlint clean except pre-existing
  `migrate.ts` warning; `tsc --noEmit` all projects pass). Evidence:
  `docs/evidence/verify-2026-09-13-065159.log`.
- `./scripts/run-test.sh` → 4 files / 12 tests passed.
- Cycle-2 ACTION_REQUIRED (backup verify in `resetLocalReplica`) resolved;
  behavior verified: non-ENOENT backup failure aborts recovery, `ENOENT`
  proceeds with cleanup.