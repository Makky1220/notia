# Walkthrough: Notia website homepage + app rename

- Date: 2026-12-08
- Branch: `feat/new-homepage`
- Diff size: 53 files, ~2,254 insertions / ~3,250 deletions (most deletions are the lockfile after removing `void` and the old single-file page)

## Why this is large

Two related changes landed on one branch:

1. `apps/www` was rebuilt from a one-note download page into a full product landing page.
2. The product and repository were renamed from `note-app-desktop` to `Notia`.

The rename touches many files mechanically (imports, titles, fixtures); the real review surface is the website components and the identity config.

## Suggested review order

1. `apps/www/src/App.tsx` — section order and skip link.
2. `apps/www/src/components/AppPreview.tsx` — decorative hero mockup (CSS/DOM, `aria-hidden`).
3. `apps/www/src/components/FeatureShowcase.tsx` — four alternating sections with CSS/SVG visuals.
4. `apps/www/src/components/DownloadSection.tsx` — honest "Coming soon" state, no fake metadata.
5. `apps/www/src/components/FaqSection.tsx` + `SiteHeader.tsx` — accessible toggles.
6. `apps/www/src/index.css` — theme tokens reuse, marketing utilities, reduced-motion reset.
7. `apps/www/index.html` — metadata and social tags.
8. `apps/electron-vite/electron-builder.yml` + `apps/electron-vite/package.json` + `packages/ui/package.json` — rename identity.
9. `pnpm-lock.yaml` — regenerate with `pnpm install`; do not review line by line.

## Website behaviour

- Sticky header with anchor navigation and a mobile menu (`aria-expanded`, `hidden` attribute).
- Hero with a DOM/CSS app mockup instead of a screenshot, so it stays sharp and themable.
- Value props, four showcases, feature grid, privacy band, download, FAQ, final CTA, footer.
- All copy in English, dark theme using the app's `--app-*` tokens, `#0a84ff` accent with the purple brand gradient limited to logo/hero.
- Animations are restrained and disabled by `prefers-reduced-motion`.

## Rename behaviour

- Display name: `Notia`.
- Packages: `notia`, `@notia/desktop`, `@notia/ui`.
- Electron: `appId com.notia.app`, `productName Notia`, Windows executable `notia`.
- Git fallback identity: `Notia` / `notia@localhost`.
- Repository: `github.com/Makky1220/notia` (renamed; old URLs redirect).
- Vault templates: `.note-app/templates` → `.notia/templates`.

## Known impacts

- `appId` / package name changes move the userData directory.
- Existing `.note-app/templates` folders are not migrated automatically.
- `wrangler.toml` names a new Cloudflare Pages project (`notia-www`) that must exist before deploy.
- Local checkout directory names keep the old slug; only the repository was renamed.

## Verification

- `docs/reports/self-review-2026-12-08-www-homepage.md`
- `docs/reports/verify-2026-12-08-www-homepage.md`
- `docs/reports/test-2026-12-08-www-homepage.md`
