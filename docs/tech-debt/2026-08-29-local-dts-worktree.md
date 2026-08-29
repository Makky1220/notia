# Local-only type declaration files break worktree-based type checking

## Context

`src/global.d.ts` and `src/env.d.ts` are matched by `.gitignore:25` (`*.d.ts`) and
do not exist in task worktrees created from a clean base. `tsc --noEmit` in a
worktree therefore silently drops the `window.api` augmentation unless the files
are manually recreated there. This was worked around in the image drag-drop
feature by copying both files into the worktree (not committed).

## Impact

- tsc in a worktree can pass while the real `window.api` shape is missing type
  coverage; type errors surface only at PR/diff time vs the root checkout.
- Every future worktree-based task must remember to re-copy these files.

## Trigger to pay down

- Commit them (they are intentionally local), or move the declarations into a
  tracked module/`tsconfig` include so they exist on every clean checkout.

## Related

- docs/plans/active/2026-08-29-image-drag-drop-insert.md (Implementation notes)
- docs/reports/self-review-2026-08-29-image-drag-drop-insert.md
