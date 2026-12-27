# Self-review report: feat(git): add git management UI

- Date: 2026-12-27
- Plan: docs/plans/active/2026-12-27-git-management-ui.md
- Reviewer: Claude Code (self-review)
- Scope: diff between main @ 456abb6 and feat/git-management-ui @ fdeeba8

## Evidence reviewed

- `git diff HEAD~1 HEAD` (12 files, +1058/-4)
- TypeScript typecheck (desktop node + web): pass
- ESLint lint: clean
- Prettier format check: clean
- Test suite (desktop unit): 609/609 pass

## Findings

<!-- Area recommended values: naming, readability, unnecessary-change, typo,
     null-safety, debug-code, secrets, exception-handling, security, maintainability -->

| Severity | Area | Finding | Evidence | Recommendation |
| -------- | ---- | ------- | -------- | -------------- |
| Low | readability | `parsePorcelainLine` uses `as [string, string]` cast on `xy.split('')` | `git.ts` | Safe because `xy` is always exactly 2 chars from `line.slice(0, 2)`. No action needed. |
| Low | maintainability | `commit()` calls `getStatus()` once to check staged entries, then `runGit(['commit'])` — two `git` invocations where `commitAll` reuses a single staged check | `git.ts` | Mirrors existing `commitAll` pattern; acceptable for v1. Could combine into one `git commit --dry-run` check in a follow-up. |
| Low | null-safety | `GitDiff` shows `diff === '' ? '(no diff)' : diff` where `null` means "no file selected" and `''` means "empty diff" | `GitView.tsx` | The null vs empty-string distinction is intentional (null = no selection). No action needed. |
| Low | maintainability | `statusBadge` maps `xy` to Tailwind color classes via a literal `Record` | `GitView.tsx` | All color classes resolve via Tailwind v4 arbitrary-value-free utilities already used elsewhere. No action needed. |

## Positive notes

- All new main-process helpers reuse the existing `runGit`/`GitError` wrapper, keeping Electron-free testability.
- IPC handlers guard on missing vault root (`vaultService.getRoot()`), returning early instead of throwing.
- UI gates the git tab on `gitEnabled` so git-less machines show no broken surface.
- Error paths use `flashStatus` consistent with the rest of the app.
- New unit tests cover `getStatus`, `getLog`, `getDiff`, `commit`, `stageFile`, `unstageFile`, `discardFile`.

## Tech debt identified

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| `commit()` performs `git status` + `git commit` as two shell calls | Low | v1 simplicity; matches existing `commitAll` structure | If commit latency becomes noticeable in large vaults | self-review-2026-12-27-git-management-ui.md |

## Recommendation

- Merge: yes
- Follow-ups: none blocking; the tech-debt row above is a candidate for a future perf pass.
