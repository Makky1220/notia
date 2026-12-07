# Note App — Website (`apps/www`)

The marketing and download landing page for [Note App](../electron-vite). It is a
static React site built with Vite and Tailwind CSS v4, deployed to Cloudflare Pages.

The page is English-only and uses the same `--app-*` theme tokens as the desktop
app so the website and the product share one visual language.

## Commands

Run from the repository root:

```sh
pnpm run dev:www        # start the Vite dev server
pnpm run build:www      # typecheck and produce apps/www/dist
pnpm run test:www       # run the homepage tests
pnpm run typecheck:www  # tsc project check
pnpm run lint           # repository-wide lint
pnpm run format         # format the workspace
```

## Structure

- `src/App.tsx` — composes the page sections and the skip link.
- `src/components/` — one component per section:
  - `SiteHeader`, `Hero`, `AppPreview`, `ValueProps`
  - `FeatureShowcase` (four alternating feature sections with CSS/SVG visuals)
  - `FeatureGrid`, `PrivacyBand`, `DownloadSection`, `FaqSection`
  - `FinalCta`, `SiteFooter`
  - shared primitives: `CtaButton`, `SectionHeading`, `GitHubIcon`
- `src/lib/links.ts` — GitHub, releases, and docs URLs in one place.
- `src/index.css` — Tailwind import, `--app-*` tokens, marketing utilities, and
  the `prefers-reduced-motion` reset.
- `index.html` — page title, description, and social metadata.

The hero app preview is decorative DOM/CSS (`AppPreview`) rather than an image.
It is hidden from assistive technology and can be replaced with a real screenshot
later without touching the rest of the page.

## Content rules

- Product claims should be traceable to the repository README (storage, search,
  graph, Git autosave, themes, templates, and so on).
- **Downloads are not published yet.** Keep the honest "Coming soon / Not
  available yet" state and the releases link. Do not add placeholder version
  numbers or checksums.
- Copy is English-only for now. If i18n is added, keep the section components
  content-driven.

## Theme

`src/index.css` mirrors the desktop default-dark theme tokens. When the desktop
theme tokens change, update `apps/www/src/index.css` at the same time.

## Deployment

`wrangler.toml` configures Cloudflare Pages with `dist` as the build output.
Build with `pnpm run build:www` and deploy the `apps/www/dist` directory.
