# Plan: Note App Download Page (`apps/www`)

## Objective

Build a download page for the Electron-based Markdown note app at `apps/www`, deployed to Cloudflare Pages. The page is in English and serves as the marketing/download landing page. It also integrates `void` (void-zero Cloudflare library) as the foundation for a future plugin marketplace.

## Background

- `apps/www` exists as a minimal Vite + React 19 + TypeScript scaffold (only "Hello" rendered).
- `@note-app/ui` package provides shared UI components (`Button`, `CommandPalette`, `ContextMenu`, `FontInput`).
- Desktop app (`apps/electron-vite`) uses Tailwind CSS v4 with `--app-*` theme tokens defined in `index.css` and exposed via `@theme`.
- No `wrangler.toml` or Cloudflare config exists yet.
- `void` (v1.12.2) is available on npm and exports Cloudflare-oriented runtimes (`./ai`, `./db`, `./kv`, `./ws`, `./env`).

## Scope (in this iteration)

1. Add `tailwindcss` + `@tailwindcss/vite` (v4, matching desktop app) to `apps/www`.
2. Add `void` dependency to `apps/www` for future plugin marketplace.
3. Create `wrangler.toml` for Cloudflare Pages deployment.
4. Configure Vite to use Tailwind plugin.
5. Set up `index.css` with `@import 'tailwindcss'` and `--app-*` theme tokens (synced with desktop app).
6. Build the download page (English), sections:
   - Hero: tagline, description, OS download buttons (macOS/Windows/Linux), screenshot placeholder.
   - Features: local-first, Markdown + frontmatter, FTS5 search, wiki-link graph, tags, Git autosave, live preview, themes/transparency.
   - Download: version list, checksums, install instructions per OS.
   - Plugins / Marketplace: `void`-powered placeholder ("Coming Soon").
   - FAQ: offline behavior, data location, Electron details.
   - Footer: GitHub, docs, license, privacy policy.
7. All download buttons link to repo Releases / "Coming Soon" (no actual installers yet).
8. Run `pnpm run format`, `pnpm run lint`, `pnpm run typecheck:www`, `pnpm run test:www` (or equivalent).
9. Commit with Conventional Commits format: `feat(www): add download page with Cloudflare Pages config and void integration`.

## Out of scope (future)

- Actual plugin marketplace implementation (void runtime wiring).
- Actual installer binaries / auto-update.
- i18n beyond English.
- Blog / documentation sections beyond FAQ.

## Acceptance criteria

- `pnpm run dev:www` starts the dev server and shows the download page.
- `pnpm run build:www` produces a static build suitable for Cloudflare Pages.
- `wrangler.toml` is present and valid for Cloudflare Pages.
- `void` is imported and used in the Plugins/Marketplace section (even if just as a placeholder import).
- Page is responsive and uses the same `--app-*` design tokens as the desktop app.
- All strings are in English.
- Typecheck, lint, format, and tests pass.

## Files to create/modify

- `apps/www/package.json` — add `tailwindcss`, `@tailwindcss/vite`, `void` deps.
- `apps/www/vite.config.ts` — add Tailwind plugin.
- `apps/www/src/index.css` — `@import 'tailwindcss'` + `@theme` block with `--app-*` tokens.
- `apps/www/wrangler.toml` — Cloudflare Pages config.
- `apps/www/src/App.tsx` — full download page (sections listed above).
- `apps/www/src/App.css` — any page-specific styles.
- `apps/www/public/favicon.svg` — reuse existing.
- `/Users/masaki/.opencode/plan/2026-11-29-www-download-page.md` — this plan.
