# Self-review: Notia website homepage + app rename

- Date: 2026-12-08
- Branch: `feat/new-homepage` (base `main` @ `0284df0`)
- Reviewer: implementation agent
- Scope: `apps/www/` landing-page rebuild and the `note-app-desktop` → `Notia` rename
- Evidence: `docs/evidence/verify-2026-12-08-164820.log`, `docs/evidence/test-2026-12-08-164820.log`, `docs/evidence/build-2026-12-08-164820.log`

## Verdict

No CRITICAL findings. The diff is safe to hand off for human review.

## What was reviewed

- `apps/www/src/App.tsx` section composition and skip link.
- `apps/www/src/components/*` (header, hero, mockup, showcases, download, FAQ, CTA, footer).
- `apps/www/src/index.css` tokens, marketing utilities, reduced-motion reset.
- `apps/www/src/App.test.tsx` coverage of the new structure.
- `apps/www/index.html` metadata.
- Rename surface: package names, `@notia/*` imports, `electron-builder.yml`, app id, window titles, git fallback identity, links, wrangler project name.

## Checklist

| Check                        | Result | Notes                                                                                                                                                                                       |
| ---------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Naming and readability       | Pass   | One component per section; primitives (`CtaButton`, `SectionHeading`) reused; `lib/links.ts` centralizes URLs.                                                                              |
| Unnecessary changes          | Pass   | Removed dead `App.css`; removed unused `void` dependency; deleted fake version/checksum table.                                                                                              |
| Null safety / defensive code | Pass   | DOM access confined to React props; no non-null assertions introduced.                                                                                                                      |
| Debug code / secrets         | Pass   | No `console.*`, `debugger`, `TODO`, `FIXME`, tokens or credentials in `apps/www`.                                                                                                           |
| Accessibility                | Pass   | Skip link, `aria-expanded` on menu and FAQ, `role="region"` panels, decorative mockups `aria-hidden`, visible focus ring, reduced-motion support.                                           |
| Responsiveness               | Pass   | Verified at 375 / 768 / 1280 widths; no horizontal overflow (`scrollWidth === innerWidth`).                                                                                                 |
| Duplicate logic              | Minor  | `index.css` declares the `--color-app-*` variables twice (`@layer base` and `@theme`). Harmless duplication left in place to avoid a late behavior change; can be collapsed in a follow-up. |
| Test quality                 | Pass   | Tests assert structure, download honesty, FAQ/menu state, and external links via accessible roles.                                                                                          |
| Rename completeness          | Pass   | `git grep` finds no `note-app` / `Note App` references outside historical docs; typecheck, 516 desktop tests, and both builds pass after the rename.                                        |

## Observations (non-blocking)

- The GitHub repository was renamed to `Makky1220/notia`; old URLs redirect. Local directory names were intentionally left unchanged to avoid breaking worktree pointers.
- `appId` changed to `com.notia.app` and `productName` to `Notia`, so packaged and dev userData paths change. Acceptable because nothing has been released (the site says "Coming soon").
- Vault template folder moved from `.note-app/templates` to `.notia/templates`. Existing files are untouched but old templates will not be listed; a compatibility fallback is a possible follow-up.
- `apps/www/wrangler.toml` now targets a `notia-www` Cloudflare Pages project; the Cloudflare-side project must be created or renamed before the next deploy.

## Security review

- All external links use `target="_blank"` with `rel="noopener noreferrer"`.
- No user input, no network calls, no secrets in the built site.
- The static build exposes only public marketing content.
