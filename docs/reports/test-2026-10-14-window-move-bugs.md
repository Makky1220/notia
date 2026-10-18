# Test report: ノートタブがあるときもタブバーの空きでウィンドウを移動する

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-window-move-bugs.md`
- Tester: OpenCode (main context — inline fallback; no `tester` subagent in this runtime)
- Scope: `git diff main...HEAD` — `Header.tsx`, `Header.stories.tsx`
- Evidence: `docs/evidence/test-2026-10-14-window-move-bugs.log`

## Test execution

| Suite / Command                                                                                                    | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------------------------------------------------------------------------------ | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-test.sh` (unit, scope=changed, `vitest run --project unit`)                                         | 285   | 285    | 0      | 0       | 3.92s    |
| `pnpm exec vitest run --project storybook src/renderer/src/components/layout/Header/Header.stories.tsx` (chromium) | 3     | 3      | 0      | 0       | 1.08s    |

## Coverage

- Statement: not collected (no coverage run configured for these commands).
- Branch: not collected.
- Function: not collected.
- Notes: The unit project (`vitest.config.ts` → `environment: 'node'`, `include: ['src/**/*.test.ts']`) has no DOM environment, so `Header.tsx` has no unit test by design. The new behavioral coverage for this change lives in the Storybook `play` functions, run in a real headless chromium via the `storybook` vitest project.

## Failure analysis

| Test     | Error | Root cause | Proposed fix |
| -------- | ----- | ---------- | ------------ |
| _(none)_ |       |            |              |

## Regression checks

| Previously broken behavior                                                                        | Status                              | Evidence                                                                                                               |
| ------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Header empty space did not drag the window when ≥1 tab was open (full-width `no-drag` tab column) | Covered by automated DOM assertions | `WithTabs` / `SidebarClosed` play: `tabColumn.width < dragWrapper.width` and `dragWrapper` is `drag`.                  |
| `no-drag` leaking across the whole header when tabs are open                                      | Covered                             | `EmptyTabs` play: exactly one `no-drag` in `<header>`; `WithTabs` play: `no-drag` column is narrower than its wrapper. |
| Tab select / close regressed by the markup change                                                 | Covered                             | `WithTabs` play: click chip → `onSelectTab('tab-2')`; click close → `onCloseTab('tab-1')`.                             |
| Menu button unreachable after markup change                                                       | Covered                             | `SidebarClosed` play: click menu → `onMenuClick` called.                                                               |
| Existing unit suite                                                                               | Pass                                | 285/285 unit tests still pass.                                                                                         |

## Test gaps

- **Actual window movement** by dragging a frameless Electron header is a native behavior and is not testable in Storybook/CI. Requires manual verification: `pnpm run dev`, DevTools closed, drag the header empty space with tabs open.
- **Horizontal-scroll-then-click** (many tabs overflowing) is not exercised; no story forces tab overflow.
- **Storybook suite is not part of `pnpm run test`** (`test` = `vitest run --project unit`). The Header stories must be run explicitly with `--project storybook`; CI coverage of the `play` assertions depends on the project's Storybook CI, not the default test script.

## Verdict

- Pass: Unit 285/285, Header story 3/3. No failures.
- Fail: none.
- Blocked: none.
