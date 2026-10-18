# Self-review report: ノートタブがあるときもタブバーの空きでウィンドウを移動する

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-window-move-bugs.md`
- Reviewer: OpenCode (main context — inline fallback; no `reviewer` subagent in this runtime)
- Scope: `git diff main...HEAD` — `Header.tsx`, `Header.stories.tsx`, plan doc

## Evidence reviewed

- `git diff main...HEAD` (254 insertions, 26 deletions across 3 files)
- `src/renderer/src/components/layout/Header/Header.tsx` (full file)
- `src/renderer/src/components/layout/Header/Header.stories.tsx` (full file)
- Surrounding drag-region precedent: `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx:184-190`

## Findings

| Severity | Area            | Finding                                                                                                                                                                                                                   | Evidence                                | Recommendation                                                                                                                           |
| -------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| LOW      | maintainability | `getBoundingClientRect().width` comparison in the `play` assertions depends on the Storybook viewport being wider than the one/two tab chips. A very narrow viewport could make the tab column fill the wrapper and fail. | `Header.stories.tsx` (3 play functions) | Acceptable for the fixed `layout: 'fullscreen'` preview; if it ever flakes, add an explicit `parameters.viewport` or a `minWidth` guard. |
| LOW      | readability     | `tabColumn!` / `dragWrapper!` non-null assertions rely on the preceding `expect(...).not.toBeNull()`. Non-null assertions do not narrow types.                                                                            | `Header.stories.tsx` play functions     | Fine for test code; a small `if (!tabColumn) throw ...` helper would remove the assertions if this grows.                                |

No CRITICAL, HIGH, or MEDIUM findings.

## Positive notes

- The fix targets the exact root cause (the full-width `no-drag` tab column) with a minimal, local change; no IPC or window-creation changes.
- The empty-tab-column case is made explicit (`tabs.length > 0 && ...`) instead of relying on Chromium's "empty no-drag box is not excluded" quirk, which makes the behavior robust against future markup changes.
- Comments are placed at the two non-obvious spots (why the wrapper re-declares `drag`, why the column is content-width) and match the existing Japanese comment style.
- Story `play` functions assert the drag/no-drag boundaries at the DOM level and also cover tab select/close and the menu button, turning the regression into a browser-run check.
- `as any` on `WebkitAppRegion` follows the established repo pattern (`NoteSidebar.tsx`), so no new style debt.

## Tech debt identified

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| _(none)_  |        |              |                     |                     |

## Recommendation

- Merge: Yes — no blocking findings.
- Follow-ups: Real-window dragging still requires a manual check in a DevTools-closed Electron window; record as a known gap in the PR (device/OS-level behavior is not reproducible in Storybook/CI).
