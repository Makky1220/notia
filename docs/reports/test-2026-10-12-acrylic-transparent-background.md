# Test report: feat/acrylic-transparent

- Date: 2026-10-12
- Plan: docs/plans/active/2026-10-12-acrylic-transparent-background.md
- Tester: opencode (test skill)
- Scope: unit tests (`--project unit`) and the touched Storybook story file
  (`--project storybook`, `SettingsModal.stories.tsx`).
- Evidence: `docs/evidence/test-2026-10-12-acrylic-transparent-background.log`

## Test execution

| Suite / Command                                               | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------------------------- | ----- | ------ | ------ | ------- | -------- |
| `HARNESS_VERIFY_MODE=test ./scripts/run-test.sh` (unit, full) | 253   | 253    | 0      | 0       | 3.95s    |
| `vitest --project unit` (touched files only)                  | 21    | 21     | 0      | 0       | —        |
| `vitest --project storybook SettingsModal.stories.tsx`        | 7     | 7      | 0      | 0       | 1.20s    |
| `vitest --project storybook Editor.stories.tsx`               | 5     | 5      | 0      | 0       | 2.13s    |

Delta from base (`main` @ `25d7822`): +1 test file, +16 tests.

### New / changed test files

| File                                             | Cases | Covers                                                                                                                                                                                                                                               |
| ------------------------------------------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/window-backdrop.test.ts` (new)         | 8     | `backdropForPlatform` for darwin/win32/linux × enabled/disabled; `applyWindowBackdrop` calls the right APIs and restores the fallback.                                                                                                               |
| `src/renderer/src/plugins/runtime.test.ts` (new) | 5     | `themeToTranslucentCss`: gating attribute, token mixing, foreground untouched, light-theme opacity, empty result.                                                                                                                                    |
| `src/main/db/settings-model.test.ts` (+3)        | 8     | appearance default `false`, `true` round-trip, non-boolean coercion.                                                                                                                                                                                 |
| `SettingsModal.stories.tsx` (+2 stories)         | 7     | Toggle renders/enabled; unsupported platform renders disabled copy.                                                                                                                                                                                  |
| `Editor.stories.tsx` (+1 story)                  | 5     | `TransparentGutter`: in transparent mode the line-number gutter paints **no** background of its own (`rgba(0,0,0,0)`) while `.cm-editor` still does — guards against the gutter re-painting `--app-editor-bg` and double-compositing to near-opaque. |

## Coverage

- Statement: not instrumented (project does not enable coverage in the unit
  project; `@vitest/coverage-v8` is present but not wired to `pnpm run test`).
- Branch: n/a (not measured).
- Function: n/a (not measured).
- Notes: the changed logic is fully exercised by value-based unit tests
  (platform matrix, boolean coercion, CSS string derivation). The
  `%`-branch in `applyWindowBackdrop` is covered for both macOS and Windows and
  for an unsupported platform.

## Failure analysis

| Test | Error | Root cause   | Proposed fix |
| ---- | ----- | ------------ | ------------ |
| —    | —     | No failures. | —            |

## Regression checks

| Previously broken behavior                                                         | Status | Evidence                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Existing settings merge unaffected by the new `appearance` field                   | Pass   | `settings-model.test.ts` "does not disturb the other settings" still green.                                                                                                                                              |
| Existing theme/plugin CSS injection unaffected                                     | Pass   | `runtime.test.ts` covers the new function in isolation; full unit suite (20 files) green.                                                                                                                                |
| SettingsModal layout/stories not broken by the new section                         | Pass   | Storybook project 7/7; typecheck green.                                                                                                                                                                                  |
| CodeMirror line-number gutter double-composited to near-opaque in transparent mode | Pass   | `Editor.stories.tsx` → `TransparentGutter` asserts the gutter background is `rgba(0,0,0,0)`; `editor-theme.ts` sets `.cm-gutters { background-color: transparent }` so it shows `.cm-editor`'s single translucent layer. |

## Test categories

- **Normal path**: platform matrix (darwin/win32/linux × on/off), appearance
  `true`/`false`, translucent CSS for dark/light.
- **Error path**: non-boolean `appearance.transparentBackground` values coerced
  to `false`; theme without surface tokens returns `''`; unsupported platform is
  a no-op.
- **Regression**: existing settings-model / runtime behavior unchanged.

## Test gaps

- **Native material rendering** cannot be asserted in unit tests (needs a real
  window/OS). macOS vibrancy and Windows acrylic are covered only at the API-call
  level via a fake `BackdropTarget`.
- **Windows acrylic** is not exercised on Windows hardware in this environment.
- **End-to-end toggle** (renderer IPC → main → window material) is not covered by
  an automated integration test; the wiring is verified by reading the code and
  by the `settings:set` → `applyWindowBackdrop` call path.
- Storybook suite is run only for the touched story file here; the full
  Storybook project is excluded from CI by design (`pnpm run test` runs
  `--project unit`).

## Verdict

- Pass: 253/253 unit tests and 7/7 touched Storybook tests; no failures.
- Fail: none.
- Blocked: none. Proceed to `/sync-docs`.
