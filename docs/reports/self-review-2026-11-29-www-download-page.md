# Self-review report: Note App download page (`apps/www`)

- Date: 2026-11-29
- Plan: `/Users/masaki/.opencode/plan/2026-11-29-www-download-page.md`
- Reviewer: implementation agent
- Scope: `git diff HEAD~1` for `apps/www/` + `pnpm-workspace.yaml` + `pnpm-lock.yaml`

## Evidence reviewed

- `git diff HEAD~1 -- apps/www/package.json apps/www/src/App.tsx apps/www/src/index.css apps/www/vite.config.ts apps/www/wrangler.toml pnpm-workspace.yaml`
- `apps/www/src/App.tsx` (full file, 381 lines)
- `apps/www/src/index.css` (full file, 121 lines)
- `apps/www/vite.config.ts`, `apps/www/wrangler.toml`, `apps/www/package.json`
- Verified `tsc --noEmit`, `vp lint`, `vp fmt --check`, `vp build` all pass for `apps/www`

## Findings

<!-- Area recommended values: naming, readability, unnecessary-change, typo,
     null-safety, debug-code, secrets, exception-handling, security, maintainability -->

| Severity | Area               | Finding                                                                       | Evidence                                   | Recommendation                                                                                                                |
| -------- | ------------------ | ----------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Low      | maintainability    | `App.tsx` is a single ~380-line component containing all six page sections    | `apps/www/src/App.tsx` lines 128–381       | Consider splitting into per-section components (Hero, Features, Download, Marketplace, FAQ, Footer) if the page grows further |
| Low      | readability        | `key={idx}` used in `.map()` for `features`, `downloads`, `faqs` static lists | `apps/www/src/App.tsx` lines 184, 240, 332 | Acceptable for static, non-reordering lists; switch to stable IDs if lists become dynamic                                     |
| Low      | maintainability    | Download button `onClick` handlers are empty `() => {}` placeholders          | `apps/www/src/App.tsx` lines 143–145, 266  | Wire to actual installer URLs / Releases links when binaries exist                                                            |
| Low      | unnecessary-change | `pnpm-workspace.yaml` adds `workerd: true` to `allowBuilds`                   | `pnpm-workspace.yaml` line 10              | Required for `void` package's `workerd` native dependency; keep                                                               |

No CRITICAL, High, or Medium findings.

## Positive notes

- All source changes are scoped to `apps/www/`; no unrelated modifications
- Naming is clear and consistent (`DownloadItem`, `DownloadButton`, `features`, `faqs`, `CURRENT_YEAR`)
- Design tokens (`--app-*`) are shared with the desktop Electron app for visual consistency
- External links use `rel="noopener noreferrer"`; no hardcoded secrets or credentials
- No debug code, console.log, TODO markers, or commented-out code
- `void` dependency is declared but not imported client-side (avoids bundling native server modules); reserved for future Cloudflare Pages Functions marketplace
- Typecheck, lint, format, and build all pass

## Tech debt identified

| Debt item                                    | Impact | Why deferred                                          | Trigger to pay down                                                  | Related plan/report                           |
| -------------------------------------------- | ------ | ----------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------- |
| Split `App.tsx` into per-section components  | Low    | Single file is acceptable for a static marketing page | Page grows beyond current scope or section logic becomes non-trivial | `self-review-2026-11-29-www-download-page.md` |
| Replace `key={idx}` with stable IDs          | Low    | Static lists never reorder                            | Lists become dynamic / fetched                                       | `self-review-2026-11-29-www-download-page.md` |
| Wire download buttons to real installer URLs | Low    | No installers exist yet (v1 pre-release)              | Installer binaries published to GitHub Releases                      | `self-review-2026-11-29-www-download-page.md` |

_(No rows appended to `docs/tech-debt/` — all items are minor and tracked in this report.)_

## Recommendation

- Merge: yes
- Follow-ups: none blocking; the three low-severity items above are documented as follow-ups
