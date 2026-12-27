# feat: Git management UI

- Status: Draft
- Owner: Claude Code
- Date: 2026-12-27
- Related request: User request: "git管理UIを追加して" (add git management UI)
- Related issue: N/A
- Type: feat
- Branch: feat/git-management-ui (task worktree at .claude/worktrees/git-management-ui; HEAD == main @ 456abb6)

## Objective

Add a renderer-side Git management UI so users can see vault change status, stage/unstage/discard individual files, commit changes with a custom message, and view commit history — on top of the existing main-process Git foundation (`git.ts`, `vault-service.ts`, `vault:get` IPC already return `gitEnabled`).

## Scope

### In scope

1. **main process** (`src/main/vault/git.ts`): add read-only Git query helpers (`getStatus`, `getLog`, `getDiff`) and per-file mutation helpers (`stageFile`, `unstageFile`, `discardFile`, `commit` with a custom message).
2. **main process** (`src/main/index.ts`): register IPC handlers `git:status`, `git:log`, `git:diff`, `git:commit`, `git:stage`, `git:unstage`, `git:discard`.
3. **preload** (`src/preload/index.ts`, `src/preload/index.d.ts`): expose `window.api.gitStatus()`, `gitLog()`, `gitDiff()`, `gitCommit()`, `gitStage()`, `gitUnstage()`, `gitDiscard()` with TypeScript types.
4. **renderer UI** (`src/renderer/src/components/git/`): new `GitView` container + `GitFileList`, `GitCommitForm`, `GitLogList`, `GitDiffView` components using lucide-react + existing `@notia/ui` Button.
5. **App integration** (`App.tsx`, `NoteSidebar.tsx`): add a `git` sidebar tab (shown only when `gitEnabled`), state for status/log/diff, and handlers wired to `window.api.git*`.
6. **i18n** (`locales/en.ts`, `locales/ja.ts`): `git:` namespace entries.
7. **Tests**: unit tests for new `git.ts` helpers (`getStatus`, `getLog`, `getDiff`, `commit`, `stageFile`, `unstageFile`, `discardFile`).

### Out of scope

- `git push` / `git pull` / remote management (no remote concept in vault).
- Selective hunk-level staging (file granularity only).
- Git conflict resolution UI.
- Auto-commit behavior changes (existing auto-commit untouched).

## Non-goals

- Pushing/pulling to a remote repository.
- Branch creation/switching UI.
- Diff side-by-side rendering (unified diff text only).

## Assumptions

- `vaultService.getRoot()` / `vaultRoot()` returns the active vault root; handlers run only when a vault is open.
- `git` binary availability was already probed at vault open (`vault-service.isGitEnabled()`); UI gates the git tab on `gitEnabled`.
- IPC errors surface via `flashStatus` (existing pattern in `App.tsx`).
- Existing `TagList`/`TrashList` sidebar tab pattern is the model for the new `git` tab.

## Affected areas

### Main process

- `apps/electron-vite/src/main/vault/git.ts` — add `GitFileStatus`, `GitCommit`, `GitDiff` types and `getStatus`, `getLog`, `getDiff`, `stageFile`, `unstageFile`, `discardFile`, `commit` helpers.
- `apps/electron-vite/src/main/index.ts` — register `git:*` IPC handlers.

### Preload / types

- `apps/electron-vite/src/preload/index.ts` — add `window.api.git*` methods.
- `apps/electron-vite/src/preload/index.d.ts` — add `GitFileStatus`, `GitCommit`, `GitDiff` types and `window.api.git*` declarations.

### Renderer

- `apps/electron-vite/src/renderer/src/components/git/` — new directory: `GitView.tsx`, `GitFileList.tsx`, `GitCommitForm.tsx`, `GitLogList.tsx`, `GitDiffView.tsx`, `index.ts`.
- `apps/electron-vite/src/renderer/src/App.tsx` — git state, `gitStatus`/`gitLog`/`gitDiff`/`gitCommit`/`gitStage`/`gitUnstage`/`gitDiscard` handlers, sidebar tab wiring.
- `apps/electron-vite/src/renderer/src/components/layout/NoteSidebar.tsx` — add `git` tab button + render `GitView` when active; gate on `gitEnabled`.
- `apps/electron-vite/src/renderer/src/locales/en.ts`, `ja.ts` — `git:` namespace.

### Tests

- `apps/electron-vite/src/main/vault/git.test.ts` — add cases for new helpers.

## Design decisions

### Critical forks: None

The design follows established project patterns (existing `git.ts` wrapper style, existing IPC handler registration in `main/index.ts`, existing preload pattern, existing sidebar tab pattern in `NoteSidebar.tsx`). No decision meets all three critical-fork criteria.

### Sidebar tab gating

The `git` tab appears only when `vault:get` / `getVault()` returns `gitEnabled === true`. When git is unavailable on the machine, the tab is hidden entirely (consistent with the existing `gitNotFound` settings message that already informs the user auto-commit is disabled).

## Acceptance criteria

- [x] AC1: When a vault is open and git is available, a `git` tab appears in the sidebar alongside `file`/`calendar`/`trash`.
- [x] AC2: The git tab lists changed files with status (modified/added/deleted/untracked/staged) via `git status --porcelain`.
- [x] AC3: Per-file buttons stage / unstage / discard individual files.
- [x] AC4: A commit form accepts a message and runs `git commit -m <message>`; shows success/flash status.
- [x] AC5: Commit history (hash, subject, date) is listed via `git log`.
- [x] AC6: Selecting a file shows its unified diff.
- [x] AC7: `pnpm run lint`, `pnpm run typecheck`, `pnpm run format:check`, `pnpm run test:desktop` all pass.
- [x] AC8: Unit tests cover `getStatus`, `getLog`, `getDiff`, `commit`, `stageFile`, `unstageFile`, `discardFile` in `git.test.ts`.

## Implementation outline

1. **git.ts helpers** — Add types (`GitFileStatus`, `GitCommit`, `GitDiff`) and functions `getStatus`, `getLog`, `getDiff`, `stageFile`, `unstageFile`, `discardFile`, `commit`. Reuse existing `runGit` + `GitError`.
2. **IPC handlers** — Register `git:status`, `git:log`, `git:diff`, `git:commit`, `git:stage`, `git:unstage`, `git:discard` in `main/index.ts`, resolving vault root via `vaultRoot()`.
3. **Preload API** — Expose `window.api.git*` methods in `index.ts` and type declarations in `index.d.ts`.
4. **Git UI components** — Create `components/git/` with `GitView`, `GitFileList`, `GitCommitForm`, `GitLogList`, `GitDiffView`.
5. **App + sidebar integration** — Add `gitEnabled` state, git tab button in `NoteSidebar`, `GitView` rendering, handlers in `App.tsx`.
6. **i18n** — Add `git:` keys to `en.ts` and `ja.ts`.
7. **Tests** — Add unit tests to `git.test.ts` for all new helpers.
8. **Verify** — lint, typecheck, format:check, test:desktop.

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run typecheck` (desktop + ui), `pnpm run format:check`
- Spec compliance criteria to confirm: All ACs met; `git` tab hidden when `gitEnabled` is false; no push/pull/remote surface exposed.
- Documentation drift to check: No existing docs describe git UI; AGENTS.md unchanged.
- Evidence to capture: Test output, lint/typecheck/format/test results.

## Test plan

- Unit tests (`git.test.ts`):
  - `getStatus` reports modified/added/deleted/untracked files correctly.
  - `getLog` returns commits with hash/subject/date.
  - `getDiff` returns unified diff for a file; empty diff for untracked.
  - `commit` with message creates a commit and returns `{ committed: true, hash }`; no-op when clean.
  - `stageFile`/`unstageFile` toggle the index for a path.
  - `discardFile` reverts a tracked file's working-tree changes.
- Integration coverage: App-level flow (open git tab → status loads → stage file → commit → log updated) exercised via existing App test patterns or a new test file.
- Regression tests: existing `git.test.ts` cases (`ensureRepo`, `commitAll`, `hasUncommittedChanges`) unaffected; auto-commit in `vault-service.ts` untouched.
- Edge cases: empty status (clean vault); commit with no changes returns `committed: false`; diff of a deleted file; vault with no git (tab hidden, no IPC calls).

## Risks and mitigations

| Risk                                                         | Likelihood | Impact | Mitigation                                                                                     |
| ------------------------------------------------------------ | ---------- | ------ | ---------------------------------------------------------------------------------------------- |
| IPC handler runs before vault is open → `vaultRoot()` throws | Medium     | Medium | Guard handlers to return early / empty when no vault root; mirror existing `tree:get` behavior |
| `git` binary missing at runtime despite `gitEnabled`         | Low        | Low    | UI gates tab on `gitEnabled`; each handler wraps errors and flashes status                     |
| Large `git diff` output floods renderer                      | Low        | Medium | Diff requested per-file on selection only; no auto-fetch of all diffs                          |
| Commit fails (identity, hook, lock)                          | Medium     | Medium | Errors caught, `flashStatus('Failed to commit')`, no state corruption                          |

## Rollout or rollback notes

- Feature is additive; no migration or schema changes.
- Rollback: remove `components/git/`, `git:*` IPC handlers, preload methods, sidebar tab button, `git.ts` additions, i18n keys.
- No database changes.

## Open questions

- Whether the git tab should also be reachable from the header (currently sidebar-only, matching `calendar`/`trash`).

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (feat/git-management-ui; worktree at .claude/worktrees/git-management-ui)
- [x] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [x] Test artifact created (git.test.ts: 11 tests pass; full desktop suite 609/609 pass)
- [ ] PR created
