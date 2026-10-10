# Walkthrough: git-managed local vault migration (M1–M4)

- Date: 2026-10-10
- Plan: `docs/plans/active/2026-10-09-git-local-notes.md`
- Branch: `feat/migrate-local`
- Diff: `main...HEAD` — 79 files changed, 7017 insertions(+), 7804 deletions(-)
- Related PR: opens from this branch

## 1. What this PR is

Note storage moves from cloud-synced local SQLite (Turso edge sync + Better Auth)
to a **git-managed local vault**: a user-chosen directory of `.md` files is the
source of truth, the local SQLite database becomes a derived search index, and
the app auto-commits every change with the system `git` binary. The whole cloud
layer (`apps/backend`, `packages/sync-contract`, main-process sync/auth, login
UI) is deleted.

Design pins (all implemented as planned):

- File vault = source of truth; SQLite (`note-app.db`) = index + settings cache.
- Metadata lives entirely in note frontmatter: `id`, `tags`, `created`,
  `updated`, `deleted`.
- Vault title = filename stem. ID = frontmatter UUID (backfilled once on scan).
- Folder = vault-relative directory; empty folders persist via `.gitkeep`.
- Tag id = `tag:<lowercased name>`. Daily notes = `daily/<YYYY-MM-DD>.md`.
- Auto-commit: `chore: autosave <timestamp>` after a 2500 ms debounce.
- Existing SQLite notes migrate to the vault on first launch (idempotent by
  frontmatter `id`); trash moves as `deleted` frontmatter.

## 2. Deleted cloud layer

| Area              | Removed                                                                               |
| ----------------- | ------------------------------------------------------------------------------------- |
| Backend service   | `apps/backend/` (auth.ts, sync.ts, schema.ts, db.ts, wrangler.toml, wrangler scripts) |
| Contract package  | `packages/sync-contract/` (sync-types.ts, index.ts)                                   |
| Main-process sync | `apps/desktop/src/main/sync/` (sync-engine, sync-store)                               |
| Main-process auth | `apps/desktop/src/main/auth/auth-client.ts`                                           |
| Renderer auth UI  | `AccountMenu/`, `AuthModal/`                                                          |
| Dependencies      | `better-auth`, `@note-app/sync-contract`, Turso driver wiring in `pnpm-lock.yaml`     |

`repositories.ts` lost its SQLite write-side mutators in a separate dead-code
sweep (slice 14): `createFolder`/`updateFolder`/`deleteFolder`,
`createNote`/`updateNote`/`deleteNote`/`purgeNote`, trash mutations, daily-note
mutators and tag mutators were all removed because their callers now go through
the vault layer. Only read-only index functions remain (+ `LOCAL_USER_ID`).

## 3. New vault layer (`apps/desktop/src/main/vault/`)

| Module                | Role                                                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontmatter.ts`      | Parse/serialize YAML frontmatter with round-trip preservation of unknown keys, CRLF/BOM handling                                                                                                |
| `vault-store.ts`      | Filesystem scan (`scanVault`), `resolveWithinVault` escape guard, atomic write (`writeVaultFile`), move, unlink, `.gitkeep` helpers; symlinks not followed                                      |
| `vault-repository.ts` | All note/folder/tag/daily mutations as file operations + index row updates; folder delete = trash descendants + remove `.gitkeep`; `sweepExpiredTrash` purges by retention days                 |
| `vault-index.ts`      | `rebuildVaultIndex`: full scan → repopulate `folders`/`notes`/`tags`/`note_tags` in one transaction; FTS5 kept in sync by existing triggers; backfills missing frontmatter `id`                 |
| `migrate.ts`          | One-time DB→vault migration: exports SQlite notes as `.md`, idempotent by frontmatter `id`, preserves tags/trash/purged state                                                                   |
| `vault-import.ts`     | `importMarkdownIntoVault`: idempotent import of `.md` files into a vault (frontmatter `id` respected)                                                                                           |
| `watcher.ts`          | Recursive fs watcher (150 ms debounce), `.git`/`.DS_Store`/dotfile exclusion, `pause()`/`resume()` for app-initiated bulk writes                                                                |
| `git.ts`              | `runGit` (execFile), `isGitAvailable` probe, `ensureRepo` (init + identity fallback `-c user.name=Note App -c user.email=note-app@localhost`), `commitAll` (`git add -A` + conventional commit) |
| `vault-service.ts`    | Orchestrates open/close/rebuild/watch/auto-commit; 2500 ms commit debounce; `isGitEnabled()` for UI                                                                                             |

## 4. SQLite schema (`main/db/schema.ts`, v6)

- v5: `notes.rel_path` (UNIQUE) added — the vault file path for a note row.
- v6: `outbox`/`sync_meta` tables dropped (cloud removal).
- `settings-model.ts`: `vault.path` setting persisted after a successful `open()`.

## 5. Main-process wiring (`main/index.ts`, `preload/`)

- Removed IPC: `sync:*`, `auth:*`, `pullNow`/`pushNow` etc.
- Added IPC: `vault:get` (`{ path, gitEnabled }`), `vault:choose`
  (`{ path, gitEnabled }`), `vault:changed` (watcher events), `vault:import`,
  `daily:get-or-create` (date validated `^\d{4}-\d{2}-\d{2}$`).
- Startup: opens the saved vault (recovery via first-run overlay when unset),
  then `sweepExpiredTrash` with `settings.trash.retentionDays`.
- Preload `index.d.ts` updated with the new surface; types wired end-to-end.

## 6. Renderer (`renderer/src/`)

- `App.tsx`: vault first-run overlay (`vaultReady && vaultPath === null`),
  `handleChooseVault`, `handleVaultChanged` reload of non-active tabs
  (active tab is preserved to avoid clobbering in-flight edits), `gitEnabled`
  state.
- `SettingsModal.tsx`: Vault section (path + "Choose folder…" + git-absent
  warning when `gitEnabled === false`), new `GitMissing` Storybook story.
- `Header.tsx`: AccountMenu/AuthModal removed from the toolbar.
- `useCodeMirror.ts`, `note-title.ts`, markdown commands unchanged (except
  format drift pre-existing on `main`).

## 7. Docs

- `README.md`: rewritten vault-first (storage model, vault usage, git autosave,
  migration from cloud sync).
- `docs/architecture/data-model.md`: vault + derived index model, frontmatter
  spec, folder/tag id rules, git autosave, migration history (old Turso layer
  described only as removed).
- `AGENTS.md`: removed stale `@note-app/backend` dev-command reference.
- Pipeline artifacts: self-review, verify, test, cross-review triage reports.

## 8. Verification

- Static: `run-static-verify.sh` (full scope) passes; `pnpm run typecheck`,
  `pnpm run lint` green; `pnpm run build` green.
- Tests: **231/231** pass (`@note-app/desktop` 194 across 15 files, incl. 150
  vault-layer tests; `@note-app/keymap` 37). Reports:
  - `docs/reports/self-review-2026-10-10-git-local-notes.md`
  - `docs/reports/verify-2026-10-10-git-local-notes.md`
  - `docs/reports/test-2026-10-10-git-local-notes.md`
  - `docs/reports/cross-review-triage-git-local-notes.md`
- Cross-review: 18 findings → 0 ACTION_REQUIRED, 4 WORTH_CONSIDERING
  (external-edit overwrite, commit-failure UI surfacing, `open()` mutex,
  Unicode NFC/NFD in `uniqueRelPath`) — recorded as known gaps, not fixed.

## 9. Known gaps (v1 follow-ups)

1. Last-writer-wins when the same note is edited in-app and externally at once.
2. Runtime auto-commit failures are logged, not surfaced in the UI (only the
   git-absent state is).
3. No mutex on `vaultService.open()` (idempotent migration + transactional
   rebuild limit the real damage).
4. `uniqueRelPath` does not NFC-normalize Unicode filenames (APFS edge case).
5. No Electron E2E harness; AC2/AC3 verified at unit level only.
