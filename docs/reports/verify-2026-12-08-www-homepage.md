# Verify report: Notia website homepage + app rename

- Date: 2026-12-08
- Plan: `docs/plans/archive/2026-12-07-www-homepage-redesign.md`
- Verifier: implementation agent
- Scope: `apps/www/` rebuild, `note-app-desktop` → `Notia` rename
- Evidence: `docs/evidence/verify-2026-12-08-164820.log`

## Verdict

Pass.

## Plan acceptance criteria

| AC                                                                                                              | Status   | Evidence                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1 — page renders nav, hero mockup, value props, 4 showcases, grid, privacy, download, FAQ, final CTA, footer  | Verified | `App.tsx` composition; Playwright DOM check found 9 `main` sections and 32 headings.                                                                              |
| AC2 — header anchors scroll to `#features` / `#download` / `#faq`; mobile menu toggles `aria-expanded`          | Verified | Anchors present; `scroll-padding-top: 80px` positions targets below the 65px header; menu button flips `aria-expanded` and the panel uses the `hidden` attribute. |
| AC3 — download shows macOS / Windows / Linux with an honest "not published yet" state, no fake version/checksum | Verified | `DownloadSection.tsx`: three OS cards, "Coming soon" badge, GitHub Releases + build-from-source links; test asserts no `1.0.0`/checksum text.                     |
| AC4 — FAQ expands/collapses with `aria-expanded`, keyboard operable                                             | Verified | Native `<button>` toggles a `role="region"` panel; test covers open/close/open.                                                                                   |
| AC5 — `index.html` has title, description, theme-color, `lang="en"`                                             | Verified | `<html lang="en">`, title `Notia — Local-first Markdown notes`, theme-color `#1e1e1e`.                                                                            |
| AC6 — `apps/www/README.md` documents the site and commands                                                      | Verified | Rewritten overview, commands, structure, content rules.                                                                                                           |
| AC7 — format, lint, typecheck, test, build pass                                                                 | Verified | See static analysis below.                                                                                                                                        |
| AC8 — usable at 375 / 768 / 1280, decorative mockups hidden from assistive tech                                 | Verified | Playwright at three widths: HTTP 200, no console errors, no horizontal overflow; mockups use `aria-hidden="true"`.                                                |

## Rename checks (added scope)

| Check                                              | Status   | Evidence                                                                                                     |
| -------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| Display name is `Notia` across site and app titles | Verified | `index.html`, renderer `index.html` / `settings.html`, all www copy.                                         |
| Workspace packages renamed                         | Verified | `notia`, `@notia/desktop`, `@notia/ui`; lockfile importers updated.                                          |
| Imports resolve after scope rename                 | Verified | `typecheck:desktop` and `typecheck:www` pass; 516 desktop tests pass.                                        |
| Electron identity updated                          | Verified | `appId: com.notia.app`, `productName: Notia`, `executableName: notia`, `setAppUserModelId('com.notia.app')`. |
| Links point to the renamed repository              | Verified | `lib/links.ts` and the footer test use `https://github.com/Makky1220/notia`; the remote resolves.            |
| No stale product references in source              | Verified | `git grep 'note-app\|Note App'` finds only historical docs/specs.                                            |

## Static analysis

| Command                      | Result          | Notes                                                                                                         |
| ---------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| `pnpm run format:check`      | Passed          | 507 files formatted.                                                                                          |
| `pnpm run lint`              | Passed (exit 0) | 0 errors; pre-existing warnings in `apps/electron-vite` stories and `packages/ui` are unrelated to this diff. |
| `pnpm run typecheck:desktop` | Passed          | Both node and web tsconfigs.                                                                                  |
| `pnpm run typecheck:www`     | Passed          | `tsc -b`.                                                                                                     |
| `pnpm run build:desktop`     | Passed          | electron-vite build.                                                                                          |
| `pnpm run build:www`         | Passed          | `dist/` produced (JS 278 kB / gzip 83 kB, CSS 46 kB / gzip 8.4 kB).                                           |

## Documentation drift

| Doc                               | In sync? | Notes                                                                               |
| --------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `README.md`                       | Yes      | Title updated to `Notia`, architecture lists `apps/www`, fallback identity updated. |
| `apps/www/README.md`              | Yes      | Describes the new landing page and commands.                                        |
| `docs/architecture/data-model.md` | Yes      | Product name and git fallback identity updated.                                     |
| Historical plans/specs/reports    | N/A      | Intentionally left as point-in-time records.                                        |

## Open items

- Cloudflare Pages project `notia-www` still needs to be created/renamed outside the repository.
- Existing vaults with `.note-app/templates` will not surface those templates; files are not modified.
