# Restore window dragging beside open tabs

- Status: In progress
- Owner: Claude Code
- Date: 2026-10-14
- Related request: "Dragging an empty area of the tab bar should move the window even when one or more note tabs are open."
- Related issue: N/A
- Type: fix
- Branch: fix/window-move-with-tabs

## Objective

Restore Electron window dragging on unused space in the header tab strip when notes are open, without making interactive tabs draggable.

## Scope

- Make unused tab-strip space a window-drag region.
- Keep each tab and its close/select controls non-draggable and interactive.
- Add focused regression coverage for both an empty strip and a strip containing tabs.

## Non-goals

- Change tab layout, styling, selection, closing behavior, or window chrome.
- Change sidebar drag regions or other window behavior.
- Add end-to-end automation that attempts to move the native OS window.

## Assumptions

- Electron honors `-webkit-app-region: drag` on the tab-strip container and `no-drag` on each interactive tab.
- Existing header stories can verify the DOM drag-region contract; native window movement remains a manual smoke check.

## Affected areas

| File | Change |
| --- | --- |
| `src/renderer/src/components/layout/Header/Header.tsx` | Allow dragging on the tab-strip container and mark each tab non-draggable. |
| `src/renderer/src/components/layout/Header/Header.stories.tsx` | Add regression checks for empty space and interactive tabs. |

## Design decisions

Critical forks: None. Move the existing `no-drag` boundary from the whole tab-strip container to the individual tab items; this is the smallest change consistent with the existing Electron app-region pattern.

## Acceptance criteria

- [ ] Empty space in the header tab strip remains a drag region when there are no tabs and when one or more tabs are open.
- [ ] Each note tab, including its close control, remains non-draggable and interactive.
- [ ] Header menu controls remain non-draggable and retain their existing behavior.
- [ ] Focused regression coverage verifies drag-region styles for empty and populated tab strips.
- [ ] Lint, typecheck, formatting, and relevant Storybook tests pass.

## Implementation outline

1. Make the tab-strip container draggable and set each rendered tab item to `no-drag`.
2. Add Storybook interaction checks for the tab-strip and tab-item app-region values in empty and populated states.
3. Run focused Storybook checks and project static/format verification.

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run typecheck`, `pnpm run format:check`.
- Spec compliance criteria to confirm: tab strip is draggable; tab items and menu controls remain non-draggable.
- Documentation drift to check: no documentation change expected for this isolated bug fix.
- Evidence to capture: focused Storybook test output and `./scripts/run-verify.sh` result.

## Test plan

- Unit tests: none; this is a DOM app-region wiring fix.
- Integration tests: Storybook interaction checks for the `EmptyTabs` and `WithTabs` states.
- Regression tests: ensure the tab strip has `drag` and each tab has `no-drag`.
- Edge cases: zero tabs and multiple tabs; verify the tab's close control remains inside the non-drag region.
- Evidence to capture: `pnpm exec vitest run --project storybook` output.

## Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Chromium app-region behavior may differ from the DOM contract asserted by Storybook. | The styles may be correct while native window movement still fails. | Keep a native Electron smoke check as the final acceptance check. |
| Moving `no-drag` to the tab elements could expose tab-strip padding to window dragging. | Intended behavior; only unused space should drag. | Keep every interactive tab in its own `no-drag` region and cover populated and empty states. |

## Rollout or rollback notes

- Renderer-only change with no data or IPC impact; revert the single implementation commit if needed.

## Open questions

- None.

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [ ] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
