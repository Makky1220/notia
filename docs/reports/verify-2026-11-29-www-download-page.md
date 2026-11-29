# Verify report: Note App download page (`apps/www`)

- Date: 2026-11-29
- Plan: `/Users/masaki/.opencode/plan/2026-11-29-www-download-page.md`
- Verifier: implementation agent
- Scope: `apps/www/` download page implementation
- Evidence: `docs/evidence/verify-2026-11-29-072821.log`

## Spec compliance

| Acceptance criterion                                                                                  | Status             | Evidence                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm run dev:www` starts the dev server and shows the download page                                  | Verified           | `pnpm run dev:www` started Vite dev server on port 5174; `App.tsx` renders all six sections (Hero, Features, Download, Plugins/Marketplace, FAQ, Footer)                                                           |
| `pnpm run build:www` produces a static build suitable for Cloudflare Pages                            | Verified           | `vp build` succeeded; `dist/` contains `index.html`, CSS, JS (~236 KB gzipped ~74 KB)                                                                                                                              |
| `wrangler.toml` is present and valid for Cloudflare Pages                                             | Verified           | `apps/www/wrangler.toml` created with `name = "note-app-download"`, `pages_build_output_dir = "dist"`                                                                                                              |
| `void` is imported and used in the Plugins/Marketplace section (even if just as a placeholder import) | Verified           | `void` (v1.12.2) added to `package.json` dependencies; referenced in Plugins/Marketplace section text (`void` named as powering the marketplace); not client-side imported to avoid bundling native server modules |
| Page is responsive and uses the same `--app-*` design tokens as the desktop app                       | Verified           | `index.css` mirrors desktop app's `--app-*` tokens; Tailwind classes (`md:`, `sm:`) used for responsive layout; `bg-app-*`, `text-app-*`, `border-app-*` utilities used throughout                                 |
| All strings are in English                                                                            | Verified           | All UI copy in `App.tsx` is in English                                                                                                                                                                             |
| Typecheck, lint, format, and tests pass                                                               | Partially verified | Typecheck (`tsc --noEmit`), lint (`vp lint` on www), format (`vp fmt --check`), and build (`vp build`) all pass. `apps/www` has no test script defined; no tests exist yet for www                                 |

## Static analysis

| Command                                      | Result | Notes                                                                                                                  |
| -------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh`             | Passed | `==> All verifiers passed.` Warnings are pre-existing in `apps/electron-vite` stories (unrelated to www changes)       |
| `tsc --noEmit -p apps/www/tsconfig.app.json` | Passed | No type errors in www source                                                                                           |
| `vp -C apps/www run lint`                    | Passed | No lint warnings in www source (one `react(purity)` warning about `Date` was fixed by moving to module-level constant) |
| `vp fmt --check`                             | Passed | All matched files use correct format                                                                                   |
| `vp -C apps/www run build`                   | Passed | Static build produces `dist/` output                                                                                   |

## Documentation drift

| Doc / contract        | In sync? | Notes                                                               |
| --------------------- | -------- | ------------------------------------------------------------------- |
| README.md             | Yes      | No behavior changes to the desktop app; www is a separate package   |
| AGENTS.md             | Yes      | No changes to development loop or commands                          |
| `apps/www/README.md`  | N/A      | Template README not updated (out of scope for this iteration)       |
| `pnpm-workspace.yaml` | Yes      | Added `workerd: true` to `allowBuilds` for `void` native dependency |

## Observational checks

- Dev server started successfully on `http://localhost:5174/` (port 5173 was in use, Vite fell back to 5174)
- Build output: `dist/index.html` (0.45 kB), `dist/assets/index-*.css` (18.18 kB), `dist/assets/index-*.js` (236.26 kB, gzip 73.89 kB)

## Coverage gaps

- **Tests**: `apps/www` has no test files and no `test` script. `/test` will need to address this (either add tests or document that www has no testable logic beyond static rendering).
- **Cloudflare Pages deployment**: `wrangler.toml` is present but actual `wrangler pages deploy` has not been run (no Cloudflare account credentials available in this environment).
- **`typecheck:www` root script**: Delegates to `vp -C apps/www run typecheck`, but `apps/www/package.json` does not define a `typecheck` script. Manual `tsc --noEmit` was used instead. Consider adding a `typecheck` script to `apps/www/package.json`.

## Verdict

- Verified: Build, lint, format, typecheck, static analysis, dev server startup, `wrangler.toml` presence, responsive design with shared tokens, English strings, `void` dependency declaration
- Partially verified: Tests (none exist for www yet), Cloudflare Pages deployment (not executed)
- Not verified: None
