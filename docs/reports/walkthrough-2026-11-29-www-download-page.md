# Walkthrough: Note App download page (`apps/www`)

## Overview

This PR adds a download landing page for the Note App desktop application at `apps/www`, deployed to Cloudflare Pages. The page is in English and serves as the marketing/download entry point. It also integrates `void` (void-zero's Cloudflare library) as the foundation for a future plugin marketplace.

## Changed files

### `apps/www/src/App.tsx` (new content, ~380 lines)

Replaces the "Hello" scaffold with the full download page containing six sections:

- **Hero**: tagline, description, macOS/Windows/Linux download buttons, screenshot placeholder
- **Features**: local-first, FTS5 search, wiki-link graph, Markdown editor, Git autosave, private/secure
- **Download**: version table with checksums and per-OS download buttons
- **Plugins / Marketplace**: `void`-powered placeholder ("Coming soon")
- **FAQ**: offline behavior, data location, sync, plugin marketplace, open source
- **Footer**: GitHub, docs, license, privacy policy links

### `apps/www/src/index.css` (new, 121 lines)

Tailwind CSS v4 import + `--app-*` theme tokens synced with the desktop Electron app (`apps/electron-vite/src/renderer/src/index.css`). Exposes `bg-app-*`, `text-app-*`, `border-app-*`, `ring-app-*` utilities via `@theme`.

### `apps/www/vite.config.ts` (modified)

Added `@tailwindcss/vite` plugin to the Vite plugin list.

### `apps/www/package.json` (modified)

Added dependencies: `tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `void`. Added devDependencies: `@testing-library/jest-dom`, `@testing-library/react`, `jsdom`, `vitest`. Added `test` script.

### `apps/www/vitest.config.ts` (new)

Vitest config with jsdom environment, globals, and setupFiles.

### `apps/www/src/App.test.tsx` (new, 6 tests)

Smoke tests rendering the App component: page heading, download buttons for all platforms, features section, download table, plugins marketplace placeholder, FAQ section.

### `apps/www/src/setupTests.ts` (new)

Imports `@testing-library/jest-dom` for DOM matchers.

### `apps/www/wrangler.toml` (new)

Cloudflare Pages configuration: `name = "note-app-download"`, `pages_build_output_dir = "dist"`.

### `pnpm-workspace.yaml` (modified)

Added `workerd: true` to `allowBuilds` (required by `void` package's native dependency).

### `docs/plans/active/2026-11-29-www-download-page.md` (new)

Plan file for this work.

### `docs/reports/self-review-2026-11-29-www-download-page.md` (new)

Self-review report: 0 CRITICAL, 0 High, 0 Medium, 3 Low findings. Merge recommended.

### `docs/reports/verify-2026-11-29-www-download-page.md` (new)

Verify report: all acceptance criteria met or partially met. Static analysis passed.

### `docs/reports/test-2026-11-29-www-download-page.md` (new)

Test report: 6/6 tests passed.

### `docs/evidence/verify-2026-11-29-072821.log` (new)

Raw static verification output.

### `docs/evidence/test-2026-11-29-www-download-page.log` (new)

Raw test execution output.

## Design decisions

1. **`void` not client-side imported**: `void` is a server-side Cloudflare Workers framework that pulls in native Node modules (workerd, undici, etc.) which cannot be bundled for the browser. It is declared as a dependency and referenced in the Plugins/Marketplace section text, but not imported in `App.tsx`. Client-side import would break the Vite build.

2. **Download buttons are placeholders**: `onClick` handlers are empty `() => {}` since no installer binaries exist yet (v1 pre-release). They will be wired to GitHub Releases URLs when binaries are published.

3. **Design tokens shared with desktop app**: `--app-*` CSS variables mirror the desktop Electron app's theme for visual consistency.

4. **English only**: All UI copy is in English per requirements.

## Verification summary

| Check                        | Result                          |
| ---------------------------- | ------------------------------- |
| `tsc --noEmit` (www)         | Pass                            |
| `vp -C apps/www run lint`    | Pass (no www warnings)          |
| `vp fmt --check`             | Pass                            |
| `vp -C apps/www run build`   | Pass (static output in `dist/`) |
| `pnpm run test:www` (vitest) | 6/6 passed                      |
| Dev server startup           | Pass (localhost:5174)           |

## Remaining items

- Actual `wrangler pages deploy` to Cloudflare Pages (requires Cloudflare credentials)
- Wiring download buttons to real installer URLs when binaries exist
- Adding `typecheck` script to `apps/www/package.json` (currently delegated manually via `tsc --noEmit`)
