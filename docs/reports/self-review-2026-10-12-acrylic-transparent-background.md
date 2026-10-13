# Self-review report: feat/acrylic-transparent

- Date: 2026-10-12
- Plan: docs/plans/active/2026-10-12-acrylic-transparent-background.md
- Reviewer: opencode (self-review skill)
- Scope: diff quality only (naming, readability, unnecessary changes, typos, null
  safety, debug code, secrets, exception handling, security, maintainability).
  Spec compliance and test coverage are out of scope (see /verify and /test).

## Evidence reviewed

- `git diff` for modified files:
  - `src/main/db/settings-model.ts`, `src/main/db/settings-model.test.ts`
  - `src/main/index.ts`
  - `src/preload/index.ts`, `src/preload/index.d.ts`
  - `src/renderer/src/plugins/runtime.ts`
  - `src/renderer/src/App.tsx`
  - `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`
  - `src/renderer/src/components/settings/SettingsModal/SettingsModal.stories.tsx`
  - `README.md`
- New files:
  - `src/main/window-backdrop.ts`, `src/main/window-backdrop.test.ts`
  - `src/renderer/src/plugins/runtime.test.ts`
  - `docs/plans/active/2026-10-12-acrylic-transparent-background.md`
- Targeted reads: `src/renderer/src/plugins/runtime.ts`,
  `src/main/window-backdrop.ts`, Electron source
  (`native_window.cc`, `electron_api_browser_window.cc`, `native_window_mac.mm`)
  to confirm the `backgroundColor` / WebContents-transparency contract.

## Findings

| Severity | Area            | Finding                                                                                                                                                                                                                                | Evidence                                                          | Recommendation                                                                                                                              |
| -------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| LOW      | maintainability | Platform-support predicate is duplicated across layers: `SettingsModal.transparencySupported = platform === 'darwin' \|\| platform === 'win32'` in the renderer vs the main-process `backdropForPlatform`/`supported`.                 | `SettingsModal.tsx`, `window-backdrop.ts`                         | Acceptable: renderer must not import main-process modules. Keep both; the shared invariant is now documented in README. No action required. |
| LOW      | maintainability | The bootstrap `appearance` persist write is redundant: the `settingsReadyRef`/`syncedSettingsRef` guard (`syncedSettingsRef` is a documented leftover that is always `false`) causes one write-back of the unchanged value on startup. | `App.tsx` (new effect mirrors existing theme/font/keymap effects) | Pre-existing pattern, not introduced by this diff. Deferred; see tech-debt note.                                                            |
| LOW      | readability     | `WindowBackdrop.visualEffectState` is a single-valued field carried in the value object.                                                                                                                                               | `window-backdrop.ts`                                              | Acceptable: it documents the macOS contract and is consumed by `index.ts`.                                                                  |

No CRITICAL, HIGH, or MEDIUM findings.

### Notes on checks that passed

- **Unnecessary changes**: the diff is confined to the feature surface; no
  unrelated files, no formatting-only churn (all touched files pass `oxfmt`).
- **Naming**: `backdropForPlatform` / `applyWindowBackdrop` /
  `TRANSPARENT_BACKGROUND` / `FALLBACK_BACKGROUND` are grep-able and consistent
  with the surrounding code.
- **Null safety**: `settings:set` narrows the `unknown` partial with
  `typeof === 'object' && !== null && 'appearance' in partial` before use;
  `mergeAppearanceSettings` coerces any non-`true` value to `false`.
- **Debug code / secrets**: none (`grep` for `console.`/`TODO` in the diff is
  clean).
- **Exception handling**: no new try/catch; the pure functions cannot throw for
  in-range inputs.
- **Security**: no injection/XSS surface — CSS values come from bundled theme
  literals, and the only new IPC payload is a boolean.
- **Self-review fix applied during this pass**: `WindowBackdrop.supported` was
  previously consumed only by tests; `applyWindowBackdrop` was refactored to
  early-return on `!backdrop.supported`, removing the unused-API smell and
  consolidating the platform guard. Typecheck + 253 unit tests re-run green.

### Follow-up fix after review

A user-reported visual defect was fixed on top of the reviewed diff: the CodeMirror
line-number gutter (`.cm-gutters`) re-painted `--app-editor-bg` over `.cm-editor`,
which also paints `--app-editor-bg`; in transparent mode both layers are translucent
so they composited to ~92% (near-opaque), making the gutter strip look solid while
the rest of the editor was translucent.

- Fix: `src/renderer/src/components/editor/editor-theme.ts` sets
  `.cm-gutters { background-color: transparent }` so it shows `.cm-editor`'s single
  translucent layer. No visual change in the opaque case (same color beneath).
- Regression guard: `src/renderer/src/components/editor/Editor/Editor.stories.tsx`
  → `TransparentGutter` asserts the gutter background is `rgba(0, 0, 0, 0)` while
  `.cm-editor` still has a background.
- Re-verified: typecheck / lint / unit (253) / build green; `Editor.stories.tsx`
  5/5 (Playwright).
- Diff-quality: one-value CSS change plus a focused test; no new findings.

## Positive notes

- Native-material logic is isolated in a pure, electron-free module with a
  focused unit test matrix (per-platform × enabled/disabled, plus a fake-target
  application test).
- The translucency derivation wraps each theme's own literal token values in
  `color-mix(...)`, avoiding `var()` self-reference cycles and automatically
  covering unedited themes; foreground/border tokens are deliberately left
  opaque.
- The `backgroundColor` decision is grounded in Electron source, not guesswork,
  and the fallback color is centralized as a named constant.
- Accessibility: the toggle has an explicit `aria-label` that overrides the
  wrapping "Enabled" label, and disabled state is reflected (`disabled` +
  reduced-opacity affordance).

## Tech debt identified

| Debt item                                                                                      | Impact                                                                                                  | Why deferred                                                                                      | Trigger to pay down                                  | Related plan/report                                            |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| Startup persist write-backs are unconditional because `syncedSettingsRef` never becomes `true` | One redundant `settings:set` IPC call per startup per synchronized field (theme/font/keymap/appearance) | Pre-existing behavior; out of scope for this feature and touching it risks the settings-sync flow | When the settings persistence layer is next reworked | docs/plans/active/2026-10-12-acrylic-transparent-background.md |

Add a tech-debt entry to `docs/tech-debt/` for the row above.

## Recommendation

- Merge: **APPROVE** — no blocking findings.
- Follow-ups:
  1. Record the `syncedSettingsRef` redundancy as tech debt (done in this pass).
  2. Visually confirm the macOS vibrancy and Windows acrylic paths on real
     hardware (Windows acrylic could not be verified in this macOS environment).
