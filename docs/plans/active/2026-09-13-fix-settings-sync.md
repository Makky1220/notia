# Fix settings write races and Turso sync errors

- Status: Approved
- Owner: opencode
- Date: 2026-09-13
- Related request: User-reported unhandled `update-settings` IPC errors in the renderer console
- Related issue: N/A
- Type: fix
- Branch: fix/settings-sync-errors

## Objective

Eliminate three classes of `Error invoking remote method 'update-settings'`
failures seen in the packaged app and keep the app functional when Turso sync
credentials or local replica state are broken:

1. `ENOENT: rename settings.json.tmp -> settings.json` — concurrent
   `updateSettings` calls race on a single shared temp file.
2. `Sync(PullDb(401, "empty JWT token"))` — `initDb` enables `syncUrl` with an
   empty auth token, and a failed `initDb` leaves `client`/`db` null, breaking
   every subsequent IPC call.
3. `Sync(InvalidLocalState("db file exists but metadata file does not"))` —
   a corrupted local embedded replica (db + blob_storage present, metadata
   missing) fails to open.

## Scope

- `src/main/settings.ts`: serialize read-modify-write + unique temp files.
- `src/main/db/client.ts`: require complete sync credentials; resilient
  `initDb` (fallback to local-only, auto-recover InvalidLocalState); expose
  sync status; make `syncNow` report results.
- `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`:
  never reject `update-settings`; add `get-sync-status`; `sync-now` returns status.
- Renderer (`App.tsx`, `SettingsModal.tsx`): sync status display + manual sync.
- Tests: `src/main/settings.test.ts`, `src/main/db/test/client.test.ts`,
  widen vitest db config to `src/main/**/*.test.ts`.

## Non-goals

- Moving settings into the DB.
- Conflict resolution UI.
- Changing the sync interval tuning.
- Migrating legacy `note-app/note-app.db` subfolder data.

## Assumptions

- libsql 0.9.30 (`@libsql/darwin-arm64` 0.5.29) semantics: an embedded replica
  whose db file exists but sync metadata is missing can only be recovered by
  removing the local replica and re-pulling (its own `RequiresCleanDatabase`
  guidance).
- Turso sync requires both a `libsql://` URL and an auth token; a URL without a
  token must not enable remote sync.
- The remote DB is the source of truth after a successful initial sync; a reset
  backs up the local db before removal so local-only rows are not silently lost.

## Affected areas

- `src/main/settings.ts`
- `src/main/db/client.ts`
- `src/main/index.ts`
- `src/preload/index.ts`, `src/preload/index.d.ts`
- `src/renderer/src/App.tsx`
- `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`
- `vitest.config.db.ts`
- New: `src/main/settings.test.ts`, additions to `src/main/db/test/`

## Design decisions

### Critical forks (resolved with user)

1. **InvalidLocalState recovery** → **auto back up + re-sync** (chosen).
   On open failure matching `InvalidLocalState`, rename local replica files
   (`note-app.db*` artifacts) to a `.backup-<ts>` copy, then re-open fresh so
   libsql re-pulls from the remote. Rejected: confirm-dialog and manual-only
   recovery — auto path is self-healing and backup preserves local-only rows.
2. **Sync status UI** → **add to Settings** (chosen). Settings modal shows
   current mode (not configured / local-only / syncing / error) and a manual
   "Sync now" button so silent sync failure is visible.
3. **initDb failure handling** → **fall back to a working local-only client**
   rather than leaving the DB uninitialized.

## Acceptance criteria

- [x] Concurrent `updateSettings` calls never produce a `.tmp` rename error; the
      final settings file is valid and merges all fields.
- [x] With a URL and no token, the app stays local-only and never issues a sync
      pull (no 401), and `createClient` never leaves the app with a null client.
- [x] `InvalidLocalState` on open triggers automatic backup + reset + re-open.
- [x] `update-settings` IPC never rejects; sync status is queryable and displayed
      in the Settings modal; manual "Sync now" reports results.
- [x] Existing repo/importer tests still pass; new settings + client tests pass.

## Implementation outline

1. `src/main/settings.ts` — promise-queued atomic read-modify-write with unique
   temp file names and a direct-write fallback.
2. `src/main/db/client.ts` — `isSyncConfigComplete`, resilient `initDb`,
   `resetLocalReplica` backup/clean/reopen, `SyncStatus` + `getSyncStatus`,
   `syncNow` returns `SyncStatus`.
3. IPC/preload — guard `initDb` in `update-settings`, add `get-sync-status`,
   change `sync-now` result shape; update `index.d.ts`.
4. Renderer — sync status + manual sync in SettingsModal; `.catch` safety on
   fire-and-forget `updateSettings`.
5. Tests + `vitest.config.db.ts` include widening.

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run typecheck`,
  `pnpm run format:check`.
- Spec compliance criteria to confirm:
  - Settings writes serialized (no `.tmp` leftovers, no lost fields).
  - No sync pull when token missing.
  - InvalidLocalState auto-recovery path exercised (unit-tested classification +
    manual E2E).
  - `update-settings` never rejects; status surfaced.
- Documentation drift to check: `docs/tech-debt/2026-08-25-settings-json-store.md`
  first row (settings unit tests now exist) — update it.
- Evidence to capture: vitest output, lint/typecheck output, manual console clean.

## Test plan

- Unit tests: `src/main/settings.test.ts` (concurrent updates, corrupt-file
  recovery, no temp leftovers); `src/main/db/test/client.test.ts`
  (`isSyncConfigComplete` boundaries, InvalidLocalState classifier).
- Integration tests: existing `repo.test.ts`, `importer.test.ts`.
- Edge cases: empty URL, token-only, non-`libsql://` URL, empty token with URL,
  simultaneous settings + import writes.
- Evidence to capture: vitest run log.

## Risks and mitigations

- Reset deletes local-only notes → backup files retained and surfaced in status.
- Network flakiness during recover re-open → falls back to local-only, retryable
  via "Sync now".
- Settings serialization changes timing → ops are tiny; ordered queue unaffected.

## Rollout or rollback notes

- Local-only fix; ships with next release. If a user hits a reset, the backup
  file path is shown/marked in status message.

## Open questions

None.

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created (`docs/reports/self-review-2026-09-13-fix-settings-sync.md`)
- [x] Verification artifact created (`docs/reports/verify-2026-09-13-fix-settings-sync.md`)
- [x] Test artifact created (`docs/reports/test-2026-09-13-fix-settings-sync.md`)
- [x] PR created

## Work evidence (openode, 2026-09-13)

- `pnpm exec vitest run -c vitest.config.db.ts` → 4 files, 12 tests passed
  (`settings.test.ts` ×5, `client.test.ts` ×2, `repo.test.ts`, `importer.test.ts`).
- `pnpm run lint` → clean except pre-existing `no-useless-catch` warning in
  `src/main/db/migrate.ts` (untouched).
- `pnpm run typecheck` → passes (`tsc --noEmit`).
- `pnpm run format:check` → pre-existing drift on main in unrelated files; all
  files changed here formatted via `oxfmt` (scoped check passes).
- Remaining: manual E2E of InvalidLocalState auto-recovery against the real
  Turso DB (blocked on running the packaged app).
