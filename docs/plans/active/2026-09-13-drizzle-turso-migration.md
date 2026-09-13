# Drizzle ORM + libSQL (Turso) storage migration

- Status: Approved
- Owner: Claude Code
- Date: 2026-09-13
- Related request: Replace file-system-backed note storage with Drizzle ORM + SQLite/Turso DB
- Related issue: N/A
- Type: refactor
- Branch: refactor/drizzle-turso-migration

## Objective

Replace the file-system-backed Markdown note storage (`.md` files + simple-git) with a
database-backed store built on Drizzle ORM + libSQL (Turso embedded replica, offline-first).
Existing `.md` notes are imported into the DB exactly once on first boot after upgrade. The
folder-tree sidebar, editor, autosave, and daily-notes calendar UX are preserved. Git
integration (simple-git, GitPanel, DiffView) is removed.

## Scope

- Add `drizzle-orm` + `@libsql/client` (+ `drizzle-kit`, `tsx` dev deps); remove `simple-git`.
- Add a `src/main/db/` layer: `schema.ts`, `client.ts`, `migrate.ts`, `repo.ts`, `importer.ts`.
- Local DB file lives at `app.getPath('userData')/note-app.db` and doubles as the Turso
  embedded replica (`syncUrl`) when Turso config is present.
- One-time importer: recursive scan of `settings.notesFolder` → folders/notes rows; `.md`
  files are read-only (never modified). Guarded by a settings flag so import runs once.
- Rewrite all note/folder/daily-note IPC handlers from path-based to id-based. Remove all
  git IPC handlers and preload API methods.
- Update renderer: remove git/diff state & components; key tree/tabs by DB ids; keep
  sidebar `file` + `calendar` tabs; adjust `TreeNode`/`EditorTab`/`AppSettings` types.
- Packaged-app support: asarUnpack for `@libsql` native bindings.

## Non-goals

- Full-text search (FTS) features.
- Conflict resolution UI beyond last-write-wins (Turso embedded replica semantics).
- Moving the settings JSON store into the DB.
- Multi-user / concurrent editing coordination.
- Export of DB notes back to `.md` files.

## Assumptions

- Turso embedded replica mode chosen (`offline: true` → local-first writes, explicit
  `client.sync()` on startup / after save / via Settings UI manual sync button).
- DB is the single source of truth after import completes.
- `@libsql/client` native N-API bindings are ABI-stable for Electron (no rebuild needed;
  `electron-builder npmRebuild: false` stays).
- electron-vite externalizes main-process deps by default → `@libsql/client` loads from
  `node_modules` at runtime, present in packaged apps.

## Affected areas

- New: `src/main/db/{schema,client,migrate,repo,importer}.ts`, `drizzle.config.ts`
- Changed: `src/main/index.ts`, `src/main/settings.ts`, `src/preload/index.ts`,
  `src/preload/index.d.ts`, `src/renderer/src/App.tsx`,
  `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx`,
  `src/renderer/src/components/layout/TreeItem/TreeItem.tsx`,
  `src/renderer/src/components/layout/Header/Header.tsx`,
  `src/renderer/src/components/editor/MarkdownEditor/MarkdownEditor.tsx`,
  `src/renderer/src/components/calendar/DailyCalendar/DailyCalendar.tsx`,
  `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`,
  `src/renderer/src/components/__fixtures__/mock-data.ts`, related stories,
  `package.json`, `electron-builder.yml`
- Deleted: `src/renderer/src/components/git/**` (GitPanel, DiffView + stories), git fixtures
  (`mockGitStatus`, `mockGitStatusConflicted`, `mockDiffContent`, `mockDiffTab`)

## Design decisions

### Critical forks (resolved with user)

1. **Turso connection mode** → **Embedded Replica (local file + cloud sync)**.
   Rationale: desktop-friendly; reads served from local SQLite file (microsecond), writes
   pushed to Turso primary, `offline: true` makes it offline-first. Requires Turso DB URL +
   auth token stored in settings; app still works without them (local-only mode).
2. **Migration policy** → **Full DB migration, remove git integration**.
   Rationale: DB becomes the single source of truth; git UI/state removed to avoid
   semantic confusion ("files tracked by git" no longer meaningful). Git history remains in
   the original folder's `.git` (untouched).
3. **Data model** → **Full folder-hierarchy modeling**.
   Rationale: preserves current sidebar tree; recursive `folders` table + `notes` with a
   nullable `dailyDate` column replaces the `daily/YYYY-MM-DD.md` filename convention.

### Implementation decisions

- **Offline-first embeddings**: `createClient({ url: 'file:…/note-app.db', syncUrl, authToken,
  syncInterval: 60, offline: true })`; explicit `sync()` after save and on app start.
- **Startup migrations**: bundle drizzle-kit-generated SQL via
  `import.meta.glob('./drizzle/**/*.sql', { eager: true, query: '?raw' })` and run through a
  small internal runner tracking applied migrations in `__drizzle_migrations`
  (mirrors drizzle's migrator) to avoid packaged-app path resolution issues.
- **Identity**: numeric autoincrement PKs; IPC and preload types address notes/folders by id.

## Acceptance criteria

- [ ] `pnpm run build` passes (tsc `--noEmit` for node+web configs and electron-vite build).
- [ ] `pnpm run lint` and `pnpm run format:check` pass.
- [ ] App boots with an existing `notesFolder` in settings → prompts import → tree renders
      from DB with correct hierarchy and daily dates.
- [ ] Note edit/autosave/rename/delete and folder create/rename/delete persist in DB and
      survive app restart.
- [ ] Calendar shows existing daily notes and creates/opens daily notes correctly.
- [ ] Git tab, GitPanel, DiffView, and all `window.api.git*` methods are gone (types fail
      compilation if any reference remains).
- [ ] DB-layer unit tests pass (repo CRUD, migration runner, importer with temp dir).
- [ ] Storybook: git stories removed; remaining stories typecheck against new id-based
      `TreeNode`/`EditorTab`.
- [ ] Packaged smoke: `pnpm run dist` builds and app runs with `@libsql` correctly shipped.
- [ ] Turso optional: with no URL/token set, app functions fully offline (local SQLite).

## Implementation outline

1. **Deps & Drizzle scaffolding** — add `drizzle-orm`, `@libsql/client`; dev `drizzle-kit`,
   `tsx`; remove `simple-git`. Add `drizzle.config.ts` + `db:generate` script.
2. **Schema** — `src/main/db/schema.ts`: `folders` (id, name, parentId FK cascade, timestamps)
   and `notes` (id, folderId FK cascade, title, content, dailyDate, timestamps).
3. **Migration runner** — `src/main/db/migrate.ts`: glob-bundled SQL, applied in order,
   recorded in `__drizzle_migrations`. Generate initial migration SQL with `drizzle-kit generate`.
4. **Client** — `src/main/db/client.ts`: resolve DB path under `userData`, build libsql
   client from settings (url + optional syncUrl/authToken), expose `db` (drizzle), `syncNow()`.
5. **Repo** — `src/main/db/repo.ts`: note/folder CRUD, `readTree()`, daily note list/create.
6. **Importer** — `src/main/db/importer.ts`: scan `notesFolder` → rows; set `dailyDate` for
   `daily/` folder; guarded by settings flag.
7. **Main IPC rewrite** — `src/main/index.ts`: id-based note/folder/daily handlers, `sync-now`,
   remove all git handlers and `simple-git`.
8. **Preload types/API** — `src/preload/index.d.ts` + `index.ts`: id-based contracts, drop git.
9. **Settings** — `src/main/settings.ts`: add `tursoDatabaseUrl`, `tursoAuthToken` sanitized
   fields; `SettingsModal` UI for Turso config + manual sync button.
10. **Renderer rework** — App.tsx (drop git/diff, id-based), NoteSidebar, TreeItem, Header,
    MarkdownEditor, DailyCalendar.
11. **Deletions & fixtures** — remove `components/git/**` and git stories; update
    `mock-data.ts`; update `sampleMarkdown` git note text.
12. **Packaging** — asarUnpack `@libsql` in `electron-builder.yml`.
13. **Tests & verification** — DB unit tests; build/lint/format; storybook; dist smoke.

## Verify plan

- Static analysis checks: `pnpm run build`, `pnpm run lint`, `pnpm run format:check`,
  `pnpm run typecheck`.
- Spec compliance criteria to confirm: all id-based API references compile; no remaining
  `window.api.git*`, `simple-git`, `GitPanel`, `DiffView`, or `type: 'diff'` references.
- Documentation drift to check: README feature list ("Sync via git"), mock fixtures,
  `docs/tech-debt/2026-08-25-settings-json-store.md` if it references storage model.
- Evidence to capture: build/lint/format output, test report, storybook pass, dist smoke.

## Test plan

- Unit tests (vitest, Node env, libsql `:memory:`):
  - repo: note/folder create→read→update→rename→delete; folder cascade; `readTree` ordering;
    daily note list/create sets `dailyDate`.
  - migration runner: applies bundled SQL in order, records in `__drizzle_migrations`,
    idempotent on re-run.
  - importer: temp dir with nested folders + `daily/*.md` imports to correct rows once;
    re-run guard blocks duplicates; excluded dirs skipped.
- Integration tests: end-to-end through `repo` against a temp-file libsql DB.
- Regression tests: storybook for NoteSidebar/TreeItem (new id-based shape), no git stories.
- Edge cases: empty folder, deep nesting, duplicate titles across folders, note with no
  folder (root), delete folder containing notes (cascade), importing when `daily` has
  non-date files (ignored).
- Evidence to capture: `pnpm vitest run` output, storybook result, build/lint logs.

## Risks and mitigations

- `@libsql/client` native binding missing in packaged app → add `@libsql` to `asarUnpack`,
  `pnpm run dist` smoke.
- Opening local replica while syncing can corrupt → single shared client instance,
  sequential sync calls.
- Offline writes fail → `offline: true` (local-first) + later `sync()`.
- Import runs twice → settings guard flag (`storageVersion`).
- drizzle migrator path resolution after packaging → bundled-SQL runner via
  `import.meta.glob`.
- Resource leak of stale libsql client when settings change → recreate client on settings
  save, close old connection.

## Rollout or rollback notes

- Import is read-only on `.md` files → originals intact. Rollback = delete `note-app.db` and
  reset the import guard flag; re-import is deterministic.
- Git history remains in the original folder's `.git`; only in-app git UI is removed.

## Open questions

- None blocking. (Turso URL/token to be supplied by user in Settings UI; no env vars needed.)

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [ ] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created