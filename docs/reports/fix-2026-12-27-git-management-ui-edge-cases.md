# Fix report: git management UI edge cases

- Date: 2026-12-27
- PR: https://github.com/Makky1220/notia/pull/87
- Commit: c919d9b fix(git): harden git management UI edge cases

## Issues fixed (pre-merge review feedback)

| #   | Issue                                                  | Root cause                                                                                                                              | Fix                                                                                                                             |
| --- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Non-ASCII paths (e.g. Japanese) mangled                | `git status --porcelain` (newline-separated) emits octal-escaped paths; the ad-hoc unquoting could not reverse `git`'s C-style escaping | Switched to `git status --porcelain=v1 -z` (NUL-separated) and parse records token-by-token                                     |
| 2   | Rename/copy pairs mishandled                           | `old.md -> new.md` remained as a single path string                                                                                     | `-z` records span two NUL-separated tokens (`XY dst\0src`); `getStatus` now joins them into `path` (dst) + `originalPath` (src) |
| 3   | `discardFile` fails on untracked / newly staged files  | `git restore --staged` fails on untracked paths; `git restore` fails on files never committed                                           | Branch by status: untracked → `git clean -f`; newly added staged → `git rm -f`; otherwise `restore --staged` + `restore`        |
| 4   | `getLog` / `unstageFile` fail on repos with no commits | `git log` throws "does not have any commits yet"; `git restore --staged` needs HEAD                                                     | `getLog` returns `[]` on failure; `unstageFile` guards with `rev-parse --verify HEAD` and no-ops when no HEAD                   |
| 5   | `getDiff` empty for staged files                       | Only working-tree diff was fetched                                                                                                      | `getDiff(root, path, cached)` supports `--cached`; UI selects `cached` based on file's `staged` flag                            |
| 6   | Index vs working-tree modifications not separated      | `modified` only reflected working tree                                                                                                  | Split into `worktreeModified` (Y column) and `stagedModified` (X column)                                                        |
| 7   | `getLog` dates locale-dependent                        | `%ad` depends on locale                                                                                                                 | `%aI` (ISO 8601); dropped unused `body` field                                                                                   |
| 8   | `commit` accepted empty message                        | No client-side guard                                                                                                                    | Empty/whitespace-only message resolves to `{ committed: false }`                                                                |
| 9   | IPC file path not validated                            | Renderer-supplied path used directly in `git` args                                                                                      | `isPathInVault(root, path)` guards all mutating/diff IPC handlers; `--` prevents option injection                               |

## Second round of fixes (pre-merge review follow-up)

| #   | Issue                                                | Root cause                                                                                                                             | Fix                                                                           |
| --- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 10  | Relative path rejected by `isPathInVault`            | `path.relative(root, path)` on a raw relative path resolves against cwd, not root, so renderer-supplied `note.md` was wrongly rejected | Resolve against root via `path.resolve(root, path)` before the boundary check |
| 11  | `/vault` vs `/vault2/x` boundary not tested          | No test for sibling-directory traversal                                                                                                | Added `/vault2/x` and relative-path (`note.md`, `../etc/passwd`) test cases   |
| 12  | `commit` scope not verified against unstaged changes | No test confirming unstaged changes stay untouched                                                                                     | Added test: only staged changes committed; unstaged modification remains      |
| 13  | `git:log` limit unbounded from renderer              | Negative/NaN/Infinity could reach `git -n`                                                                                             | Clamp renderer-supplied limit to positive range, max 1000                     |
| 14  | Discard confirmation dialog not i18nized             | Hardcoded English `window.confirm` message                                                                                             | `t('git.discardConfirm')`                                                     |

## Verification after fix

- `pnpm run typecheck:desktop` (node + web): pass
- `pnpm lint .`: clean
- `pnpm format:check`: clean on changed files
- `pnpm test:desktop`: 620/620 pass (including 22 `git.test.ts` tests)
- PR #87 pre-checks: `ensure-pr-title-prefix` pass, `ensure-pr-ready` pass

## Remaining

- Task worktree cleanup (standard flow): the worktree is at
  `.claude/worktrees/git-management-ui` on branch `feat/git-management-ui`.
  No `active-plan.json` state file exists (this session was not started via
  `/work`), so `ralph-worktree.sh cleanup --id` cannot resolve a state id.
  Manual cleanup: `./scripts/ralph-worktree.sh cleanup --id plan-git-management-ui --force-branch`
  from the repo root (state file is at
  `.git/ralph/worktrees/plan-git-management-ui.json`).
