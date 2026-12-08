# Test report: Notia website homepage + app rename

- Date: 2026-12-08
- Tester: implementation agent
- Scope: `apps/www/` homepage, desktop app after the `Notia` rename
- Evidence: `docs/evidence/test-2026-12-08-164820.log`, `docs/evidence/build-2026-12-08-164820.log`

## Verdict

Pass.

## Results

| Suite              | Command                  | Result                      |
| ------------------ | ------------------------ | --------------------------- |
| Desktop unit tests | `pnpm run test:desktop`  | 36 files / 516 tests passed |
| Website tests      | `pnpm run test:www`      | 1 file / 7 tests passed     |
| Desktop build      | `pnpm run build:desktop` | Passed                      |
| Website build      | `pnpm run build:www`     | Passed                      |

## Website test coverage (`apps/www/src/App.test.tsx`)

1. Renders the hero headline and primary download CTA.
2. Navigation links point at `#features`, `#why`, `#download`, `#faq`.
3. All four feature showcase headings render.
4. Download section lists three platforms, exposes the "not published yet" state, and contains no fake version or checksum data.
5. FAQ accordion opens and closes with `aria-expanded` and the region panel.
6. Mobile menu opens, exposes the mobile navigation, and closes.
7. Footer GitHub link points at `https://github.com/Makky1220/notia`.

## Manual / observational checks

Playwright run on 2026-12-07 against the dev server at 375 / 768 / 1280 widths:

- HTTP 200 on every viewport, zero console errors.
- `document.documentElement.scrollWidth === window.innerWidth` at all three widths (no horizontal overflow).
- Anchor navigation lands below the sticky header after the `scroll-padding-top` fix.
- Mobile menu `aria-expanded` flips `false` → `true`; FAQ panel toggles correctly.
- Screenshots reviewed for hero, feature showcase, download, privacy band, and final CTA.

The rename was verified by the full desktop suite (516 tests) plus both typechecks and both builds; no test needed changes beyond fixture names.

## Not covered

- Safari / Firefox rendering.
- Automated Lighthouse or axe audit.
- Real installer artifacts and Cloudflare deployment (none released yet).
