# Test report: Fix settings write races and Turso sync errors

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-fix-settings-sync.md
- Tester: opencode `test` skill (pipeline-internal)
- Scope: vitest node project (`vitest.config.db.ts`) — main-process layer
- Evidence: `docs/evidence/test-2026-09-13-fix-settings-sync.log`

## Test execution

| Suite / Command | Tests | Passed | Failed | Skipped | Duration |
| --------------- | ----- | ------ | ------ | ------- | -------- |
| `pnpm run test` (= `vitest run -c vitest.config.db.ts`) | 12 | 12 | 0 | 0 | ~0.26s |
| same via `./scripts/run-test.sh` (harness gate) | 12 | 12 | 0 | 0 | ~0.26s |
| `settings.test.ts` — settings store | 5 | 5 | 0 | 0 | — |
| `client.test.ts` — sync config guards / classifier | 2 | 2 | 0 | 0 | — |
| `repo.test.ts` — existing repository layer | — | pass | 0 | 0 | — |
| `importer.test.ts` — existing importer | — | pass | 0 | 0 | — |

## Coverage

- Statement: vitest default instrumentation disabled for db project (no coverage plugin) — not emitted.
- Branch: not emitted (coverage not configured).
- Function: critical helpers are boundary-tested: `isSyncConfigComplete` (6 boundaries), `isInvalidLocalStateError` (3 cases), `serializeWrite` concurrency, corrupt-file `.bak` recovery.
- Notes: network-dependent sync (`client.sync()`) intentionally not unit-tested — mocked `@libsql/client` too heavy; covered by code review + manual E2E gap.

## Failure analysis

| Test | Error | Root cause | Proposed fix |
| ---- | ----- | ---------- | ------------ |
| (none in final run) | — | — | — |

> One in-progress failure was fixed during development: `settings.test.ts`
> "recovers a corrupt settings file" failed with `ENOENT` because the parent
> config dir had not been created before `writeFileSync`. Fixed by
> `mkdirSync(dirname(filePath), { recursive: true })` in the test.

## Regression checks

| Previously broken behavior | Status | Evidence |
| -------------------------- | ------ | -------- |
| Concurrent settings writes racing the shared `.tmp` file (Bug A) | passing | `settings.test.ts` — 25 concurrent `updateSettings` + parallel field merges; no `.tmp` leftovers, all fields present |
| Remote sync enabled with an empty token (Bug B) | passing | `client.test.ts` — URL-only / token-only / non-`libsql://` cases all reject; only URL+token+scheme enables sync |
| Corrupted embedded-replica state (Bug C) | passing | `client.test.ts` — `InvalidLocalState` messages classified for auto-recovery |
| Corrupt settings file handling | passing | `settings.test.ts` — corrupt JSON backed up to `.bak`, `loadSettings` returns null |
| Missing settings file | passing | `settings.test.ts` — `loadSettings` null + rescue write merges defaults |
| Existing repo/importer regression | passing | `repo.test.ts`, `importer.test.ts` still green |

## Test gaps

- Real Turso pull/push (`client.sync()`), 401-absence, and InvalidLocalState
  auto-recovery against an actual replica require the packaged app + a real DB
  (unit-level only here).
- Renderer/UI behavior (SettingsModal badge, "Sync now" flow) is not covered by
  this node vitest project; storybook renders exist but are not run in this gate.

## Verdict

- Pass: 12/12 vitest tests across 4 files, including the two new suites
- Fail: none
- Blocked: none — the harness test gate (`run-test.sh`) now executes
  `pnpm run test` after adding the `test` script to `package.json`
  (previously "Skipping test: script not defined")

## Re-run (cycle 2, after cross-review ACTION_REQUIRED fix `5be6c87`)

- `pnpm run test` → 4 files / 12 tests passed (no behavior change to tested
  pure helpers; `initDb` fallback guard + status recording in `client.ts`,
  log-only change in `index.ts`).

## Re-run (cycle 3, after cross-review ACTION_REQUIRED `51999c8`)

- `pnpm run test` → 4 files / 12 tests passed (`resetLocalReplica` aborts on
  non-ENOENT backup failure — exercised via code walkthrough; no change to the
  tested pure helpers).