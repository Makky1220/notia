# Test report: Restore window dragging beside open tabs

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-window-move-with-tabs.md`
- Tester: Copilot CLI (inline fallback after custom subagent dispatch rejected the pinned `sonnet` model)
- Scope: Header tab-strip app-region regression and repository TypeScript tests
- Evidence: `docs/evidence/test-2026-10-14-window-move-with-tabs.log`

## Test execution

| Suite / Command                                                                                                                   | Tests | Passed | Failed | Skipped | Duration |
| --------------------------------------------------------------------------------------------------------------------------------- | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-test.sh` (final full run)                                                                                          | 285   | 285    | 0      | 0       | 3.91s    |
| Focused Header Storybook: `pnpm exec vitest run --project storybook src/renderer/src/components/layout/Header/Header.stories.tsx` | 3     | 3      | 0      | 0       | 1.21s    |
| Initial test-only run                                                                                                             | 285   | 284    | 1      | 0       | 15.34s   |
| Retry: `pnpm exec vitest run --project unit src/main/vault/vault-service.test.ts -t 'ignores .git writes'`                        | 1     | 1      | 0      | 7       | 0.70s    |

## Coverage

- Statement: Not measured.
- Branch: Not measured.
- Function: Not measured.
- Notes: Storybook interaction checks assert drag-region styles in empty and populated header states and exercise tab select/close actions.

## Failure analysis

| Test                                                     | Error                                                                                  | Root cause                                                                                                                                                                | Proposed fix                                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `createVaultService > ignores .git writes` (initial run) | Expected watcher recorder to include `real.md`, received an empty list before timeout. | Intermittent watcher timing is suspected: the isolated retry passed, and both the earlier full run and final full rerun passed. No definitive root cause was established. | No change made; unrelated to this header-only slice. Investigate if the watcher test fails consistently. |

## Regression checks

| Previously broken behavior                                  | Status              | Evidence                                                                                            |
| ----------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| Empty tab-strip area remains a drag region when tabs exist. | Pass (DOM contract) | `WithTabs` Storybook play test asserts tab-strip `drag`; `EmptyTabs` asserts same with no children. |
| Tabs and close controls remain usable in a non-drag region. | Pass                | `WithTabs` asserts each tab is `no-drag`, then verifies selection and close callbacks.              |

## Test gaps

- The tests verify Chromium app-region styles and interaction callbacks, but do not physically drag the Electron window on the operating system.
- The intermittent vault watcher failure passed both a focused retry and the final full suite; its underlying timing cause remains unknown.

## Verdict

- Pass: Final full unit suite (285/285) and focused Storybook regression checks (3/3).
- Fail: None on final run.
- Blocked: Native Electron window movement was not manually smoke-tested.
