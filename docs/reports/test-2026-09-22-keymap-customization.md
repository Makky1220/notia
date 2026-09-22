# Test report: keymap customization

- Date: 2026-09-22
- Plan: docs/plans/active/2026-09-22-keymap-customization.md
- Tester: opencode (inline fallback — `tester` subagent type unavailable in this harness)
- Scope: full branch diff vs base `090fe2cf09fc1eb4ca7b0daa8d59a8918d3cb8a9`
- Evidence: `docs/evidence/test-2026-09-22-keymap-customization.log` (+ probe stdout captured here)

## Test execution

| Suite / Command                                                                                         | Tests    | Passed  | Failed | Skipped | Duration            |
| ------------------------------------------------------------------------------------------------------- | -------- | ------- | ------ | ------- | ------------------- |
| vitest `unit` project (node) — `src/**/*.test.ts`                                                       | 49       | 49      | 0      | 0       | incl. below         |
| vitest `storybook` project (chromium) — `src/**/*.stories.tsx`                                          | 77       | 77      | 0      | 0       | incl. below         |
| `npx vitest run` total                                                                                  | **126**  | **126** | **0**  | **0**   | 4.68s (setup 8.37s) |
| Electron persistence probe `node --experimental-strip-types docs/evidence/keymap-persistence-probe.mts` | 3 phases | 3       | 0      | 0       | —                   |

Probe output:

```
PHASE1 keymap-sanitize+cache PASSED
PHASE2 keymap-restart-restore PASSED
PHASE3 keymap-reset-all PASSED
ALL KEYMAP PERSISTENCE PROBES PASSED
```

Note: `./scripts/run-verify.sh` test mode reports "Skipping test: script not defined" because `package.json` has no `test` script — a pre-existing gap (see `docs/tech-debt/2026-08-25-settings-json-store.md`). The project's de-facto test gate is `npx vitest run` + the e2e probes, which is what this report exercised (twice now: slice 4 and this phase).

## Coverage

- Statement/Branch/Function: not instrumented (no coverage config; `@vitest/coverage-v8` is installed but no project enables it — pre-existing).
- Notes:
  - Unit: `parseCombo`/`normalizeCombo`/`formatCombo`/`matchesCombo`/`resolveKeymap`/`comboFromEvent` (32 tests), catalog invariants (5), markdown commands with CM `EditorState` mock view incl. selection/placeholder/multi-line/cursor (12).
  - Storybook: KeymapSettings 6 (Default capture, DuplicateBlocked, ModifierlessWarning, EscapeCancels, BackspaceResets, ResetAll), dispatcher harness 4 (app/editor fire, modifier-less guard, disabled), SettingsModal Keybindings 1, plus all 17 pre-existing story files (regression).
  - E2E probe: sanitize+canonicalize, restart restore, reset-all-deletes (files isolated under `/tmp/keymap-e2e` + XDG/user-data-dir).

## Failure analysis

| Test     | Error | Root cause | Proposed fix |
| -------- | ----- | ---------- | ------------ |
| — (none) | —     | —          | —            |

## Regression checks

| Previously broken behavior                        | Status  | Evidence                                                                                            |
| ------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| Cmd/Ctrl+F search focus                           | passing | `app.search-notes` via dispatcher (AppActionFires story); legacy handler removed, same focus+select |
| CodeMirror editing / undo-redo                    | passing | `useCodeMirror.ts` untouched (0 diffs vs base); Editor stories (incl. EmojiCompletion typing) pass  |
| Toolbar markdown output                           | passing | MarkdownToolbar stories pass; `markdown-commands.test.ts` asserts identical wrap params/cursor      |
| Settings modal (Theme/Font/Plugins)               | passing | SettingsModal + PluginManager stories pass with the new Keybindings section added                   |
| settings.json merge/sanitize (theme/font/plugins) | passing | Probe phases + existing settings probe unaffected (isolated dirs)                                   |

## Test gaps

1. **save-note flush path** — no automated test drives the `saveRequest` signal → pending-timer flush (requires MarkdownEditor + App integration harness). Verified by inspection; story-level coverage would close this.
2. **Shift+digit keyboard capture in the browser** (`mod+shift+7/8`) — covered at unit level (`comboFromEvent` physical-key mapping) but not via a browser keydown story; identical code path.
3. **Coverage instrumentation** — no % metrics (pre-existing repo state).
4. **`run-verify.sh` test mode** — no-op without a `test` script; adding the script is tracked in tech-debt.

## Verdict

- Pass: **Yes** — 126/126 vitest tests (unit 49 + storybook 77) and 3/3 probe phases green; exit 0 on both.
- Fail: no
- Blocked: no

Gate satisfied: tests pass → proceed to `/sync-docs`.
