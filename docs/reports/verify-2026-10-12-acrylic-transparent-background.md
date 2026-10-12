# Verify report: feat/acrylic-transparent

- Date: 2026-10-12
- Plan: docs/plans/active/2026-10-12-acrylic-transparent-background.md
- Verifier: opencode (verify skill)
- Scope: spec compliance against the plan's acceptance criteria + static analysis
  (lint / typecheck). Tests are out of scope (see /test).
- Evidence: `docs/evidence/verify-2026-10-12-acrylic-transparent-background.log`
  (raw `./scripts/run-verify.sh` output; also saved by the script as
  `docs/evidence/verify-2026-10-12-093046.log`)

## Spec compliance

| Acceptance criterion                                      | Status           | Evidence                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appearance に「Transparent background」トグルが表示される | Verified         | `SettingsModal.tsx` Appearance section; Storybook story `TransparentBackground` asserts `getByText('Appearance')` and the checkbox exists (passes).                                                                                                                                                                                                                    |
| macOS で操作可 / Linux で無効表示                         | Verified         | `transparencySupported = platform === 'darwin' \|\| 'win32'`; story `TransparencyUnsupported` (`platform: 'linux'`) asserts the checkbox is `disabled` and the "Not supported on this platform." copy renders (passes).                                                                                                                                                |
| 有効時 macOS=vibrancy / Windows=acrylic                   | Verified (logic) | `window-backdrop.test.ts`: `backdropForPlatform('darwin', true)` → `vibrancy: 'under-window'`; `('win32', true)` → `backgroundMaterial: 'acrylic'`. Native rendering not verified (see gaps).                                                                                                                                                                          |
| 実行時トグルで材質 + ウィンドウ背景が切替                 | Verified (logic) | `window-backdrop.test.ts`: `applyWindowBackdrop` calls `setVibrancy`/`setBackgroundMaterial` + `setBackgroundColor(TRANSPARENT/FALLBACK)`; `index.ts` `settings:set` invokes it for all windows when the partial contains `appearance`.                                                                                                                                |
| 主要面が半透明化、文字/ボーダーは不透明                   | Verified (logic) | `runtime.test.ts`: `themeToTranslucentCss` mixes `--app-window` (55%) and `--app-editor-bg` (72%) and does **not** emit `--app-text-primary`. The CodeMirror line-number gutter (`.cm-gutters`) paints `transparent` so it shows `.cm-editor`'s single translucent layer instead of double-compositing (regression guard: `Editor.stories.tsx` → `TransparentGutter`). |
| ダーク/ライト両対応・可読性                               | Verified (logic) | `runtime.test.ts`: light theme uses a higher ratio (`--app-window` 68%).                                                                                                                                                                                                                                                                                               |
| `appearance.transparentBackground` が永続化・再起動維持   | Verified (logic) | `settings-model.test.ts`: default `false`, round-trips `true`, coerces non-booleans to `false`; persisted via `storeSettings` JSON row.                                                                                                                                                                                                                                |
| lint / typecheck / build が通る                           | Verified         | `./scripts/run-static-verify.sh` exit 0; `pnpm run build` exit 0 (earlier in this session).                                                                                                                                                                                                                                                                            |
| Storybook ストーリーが壊れない                            | Verified         | `vitest run --project storybook SettingsModal.stories.tsx` → 7 passed.                                                                                                                                                                                                                                                                                                 |

## Static analysis

| Command                          | Result        | Notes                                                                                                                                                                                                                                                  |
| -------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `./scripts/run-static-verify.sh` | pass (exit 0) | `==> All verifiers passed.` Runs `pnpm run lint` + `pnpm run typecheck`.                                                                                                                                                                               |
| `pnpm run lint` (oxlint)         | pass (exit 0) | 12 warnings, all pre-existing `react(set-state-in-effect)` / `react(purity)` warnings in untouched regions (Header, TreeItem, DailyCalendar, TagList, MarkdownEditor, App.tsx pre-existing effects, SettingsModal:67). No new warnings from this diff. |
| `pnpm run typecheck`             | pass          | `tsc --noEmit` for `tsconfig.node.json` and `tsconfig.web.json`.                                                                                                                                                                                       |
| `pnpm run build`                 | pass (exit 0) | electron-vite build; run earlier in this session after the final logic change.                                                                                                                                                                         |

## Documentation drift

| Doc / contract                                                   | In sync? | Notes                                                                                                                                                                                                                    |
| ---------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `README.md` (UI / Theme)                                         | Yes      | Added a bullet describing the toggle, platform support, persistence, runtime apply, and the `color-mix` translucency approach; revised the `backgroundColor` bullet to note it is conditional on transparency being off. |
| `AGENTS.md`                                                      | Yes      | No workflow/contract change; no update needed.                                                                                                                                                                           |
| `docs/plans/active/2026-10-12-acrylic-transparent-background.md` | Yes      | New plan artifact created for this feature (the prior `2026-10-12-modern-ui.md` plan explicitly excluded vibrancy).                                                                                                      |
| Preload contract (`src/preload/index.d.ts`)                      | Yes      | `AppSettings.appearance` + `api.platform` typed in sync with the implementation.                                                                                                                                         |
| Settings model contract                                          | Yes      | `AppSettings` extended with `appearance`; migration-free (merge-based, defaults applied).                                                                                                                                |

## Observational checks

- Storybook (`--project storybook`) rendered `SettingsModal` in headless Chromium
  (Playwright): the Appearance section, enabled state, and disabled state all
  behavior correctly (7/7 passing).
- No screenshot/walkthrough of the native vibrancy/acrylic material was captured;
  the running app requires a visible desktop session and Windows hardware for the
  acrylic path. This is recorded as a coverage gap.

## Coverage gaps

- **Windows acrylic not verified at runtime** — this environment is macOS; the
  Windows path is covered only by the pure-logic unit tests and a documented
  no-op fallback. Marked _likely but unverified_.
- **macOS vibrancy visual result not captured** — the material and the
  `color-mix` translucency are verified logically and via the CSS/DOM contract,
  but the composited appearance on screen is not captured as evidence. Marked
  _likely but unverified_.
- **Runtime `setBackgroundColor('#00000000')` on macOS** relies on Electron's
  8-digit `#AARRGGBB` parsing; confirmed by reading Electron source
  (`ToRGBAHex(SK_ColorTRANSPARENT)`), but not exercised on device.

## Verdict

- Verified: all acceptance criteria at the logic/contract level; lint, typecheck,
  build, and Storybook tests pass; docs are in sync.
- Partially verified: native window material (macOS vibrancy / Windows acrylic)
  rendering — logic and Electron-source contract verified, on-screen result not
  captured.
- Not verified: Windows acrylic behavior on real Windows hardware.
