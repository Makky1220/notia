# feat(www): Rebuild the homepage as a product landing page

- Status: Approved
- Owner: opencode
- Date: 2026-12-07
- Related request: User request: "ノートアプリ用のWebサイトを作り直したいです。" (LP full renewal, app-aligned dark theme, English only, dummy downloads, keep React + Vite + Tailwind)
- Related issue: N/A
- Type: feat
- Branch: feat/new-homepage (current worktree; HEAD == main @ 0284df0, clean tree)

## Objective

Replace the current one-note download page in `apps/www` with a cohesive product
landing page that communicates what Note App is, shows the actual app surface, and
guides visitors to download / GitHub / FAQ. Keep the existing React 19 + Vite +
Tailwind v4 stack and Cloudflare Pages deployment.

## Scope

- Rewrite `apps/www/src/App.tsx` as a composition of focused section components.
- New sticky header with anchor navigation and an accessible mobile menu.
- New hero with a CSS/DOM app mockup (window chrome, sidebar, editor, graph card,
  autosave toast) instead of the current placeholder rectangle.
- Value props, four alternating feature showcases with CSS/SVG visuals, a secondary
  feature grid, and a privacy band.
- Download section with three OS cards in an honest "not published yet" state
  (remove the fake 1.0.0 versions and checksums).
- FAQ accordion, final CTA, and footer.
- `index.html` metadata (title, description, theme-color, OGP basics).
- Update `App.test.tsx` to the new structure.
- Rewrite `apps/www/README.md` from the Vite template text.
- Add the missing `typecheck` script to `apps/www/package.json`.
- Remove the unused `void` dependency from `apps/www` (no imports remain).

## Non-goals

- Real installer artifacts, GitHub Releases API wiring, or auto-update.
- Multi-page routing, blog, documentation site, or i18n.
- New runtime dependencies.
- Plugin marketplace UI (removed from the page).
- Changing the desktop app.

## Assumptions

- The current worktree (`feat/new-homepage`, HEAD == main @ 0284df0) is the task
  worktree; it is clean and based on the default branch.
- Existing `--app-*` tokens in `apps/www/src/index.css` are the design source of
  truth and match the desktop app's default dark theme.
- No product screenshots exist in the repo, so the hero visual is reproduced with
  DOM/CSS and marked decorative for assistive tech.
- Installers are not published yet; the page must say so instead of showing fake
  version/checksum data.

## Affected areas

- `apps/www/index.html` — metadata.
- `apps/www/src/index.css` — base polish, background utilities, motion rules.
- `apps/www/src/App.tsx` — section composition.
- `apps/www/src/components/` — new section components (header, hero + preview,
  value props, showcases, feature grid, privacy, download, FAQ, final CTA, footer,
  shared CTA/section heading).
- `apps/www/src/App.test.tsx` — rewritten tests.
- `apps/www/README.md` — site-specific documentation.
- `apps/www/package.json` — `typecheck` script, drop unused `void` dependency.

## Design decisions

- **Visual direction:** app-aligned dark theme using `--app-*` tokens, blue
  `#0a84ff` as the functional accent, favicon purple `#863bff` only in the logo /
  subtle hero gradient. Chosen by the user.
- **Hero visual:** CSS/DOM app mockup rather than screenshot, so it stays in sync
  with tokens and ships without image assets. Chosen by the user.
- **Information architecture:** Nav / Hero / Value props / 4 feature showcases /
  feature grid / privacy / download / FAQ / final CTA / footer. Marketplace
  placeholder removed. Chosen by the user.
- **Motion:** restrained micro-animations only (hover, hero fade, accordion), with
  a global `prefers-reduced-motion` reset. Chosen by the user.
- **Downloads:** honest "coming soon" cards plus a Releases link; no fake version
  or checksum table.
- **Language:** English only. Chosen by the user.

## Acceptance criteria

- [x] AC1: The page renders nav, hero with app mockup, value props, four feature
      showcases, feature grid, privacy band, download, FAQ, final CTA, and footer.
- [x] AC2: Header anchors scroll to `#features`, `#download`, `#faq`; mobile menu
      opens/closes and exposes `aria-expanded`.
- [x] AC3: Download section shows macOS / Windows / Linux with a clear
      "not available yet" state and no fake version/checksum claims.
- [x] AC4: FAQ items expand/collapse with `aria-expanded` and are keyboard operable.
- [x] AC5: `index.html` has a real title, description, theme-color, and `lang="en"`.
- [x] AC6: `apps/www/README.md` documents the site and its commands.
- [x] AC7: `pnpm run format`, `pnpm run lint`, `pnpm run typecheck:www`,
      `pnpm run test:www`, and `pnpm run build:www` pass.
- [x] AC8: Layout is usable at 375 / 768 / 1280 widths, and decorative mockups are
      hidden from assistive tech.

## Implementation outline

1. Add the plan (this file).
2. Foundation: `index.html` metadata, `index.css` utility/motion polish,
   `package.json` typecheck + dependency cleanup.
3. Build section components under `src/components/`, starting with header, hero +
   app preview, then feature sections, then download/FAQ/footer.
4. Compose in `App.tsx` and update `App.test.tsx`.
5. Rewrite `apps/www/README.md`.
6. Run the quality gates and record evidence.

## Verify plan

- Static analysis checks: `pnpm run format`, `pnpm run lint`,
  `pnpm run typecheck:www`, `pnpm run build:www`.
- Spec compliance criteria to confirm: AC1–AC8 via code inspection and tests.
- Documentation drift to check: `apps/www/README.md`, root README mentions of
  `apps/www`, and the archived www download-page plan.
- Evidence to capture: verify log, test output, build output, screenshots at 375 /
  768 / 1280.

## Test plan

- Unit tests (`App.test.tsx`):
  - hero H1 and primary CTA point to `#download`
  - nav anchors exist
  - four feature headings render
  - three platform cards render with the coming-soon state
  - FAQ toggles `aria-expanded`
  - mobile menu toggles
  - footer GitHub link
- Integration tests: none beyond the page render (static page).
- Regression tests: existing tests are replaced; no desktop app tests affected.
- Edge cases: reduced motion (CSS), keyboard focus order, narrow viewport.
- Evidence to capture: `pnpm run test:www` output.

## Risks and mitigations

| Risk                                 | Likelihood | Impact | Mitigation                                                                                |
| ------------------------------------ | ---------- | ------ | ----------------------------------------------------------------------------------------- |
| CSS mockup drifts from the real app  | Medium     | Low    | Keep it decorative, isolated in `AppPreview.tsx`; easy to replace with a screenshot later |
| Misleading product claims            | Medium     | High   | Base copy on README facts; downloads explicitly marked unpublished                        |
| Tailwind token typos break the build | Low        | Medium | Use only existing `--app-*` tokens; run typecheck/build                                   |
| Accordion a11y regressions           | Low        | Medium | Button + `aria-expanded` + conditional panel; test toggling                               |
| jsdom cannot verify visuals          | High       | Low    | Verify layout manually in the dev server; tests cover semantics                           |

## Rollout or rollback notes

- Static Cloudflare Pages build; no backend or data changes.
- Rollback: revert the `apps/www` commit; previous page remains in git history.

## Open questions

- None blocking. Real screenshots / release wiring are follow-ups.
- Execution note: implementation ran inline in the existing `feat/new-homepage`
  worktree (clean, based on `main` @ 0284df0). No separate task worktree was
  created because this session already ran inside one and the `implementer`
  subagent is not available in this environment.

## Progress checklist

- [x] Plan approved in conversation
- [x] Plan recorded
- [x] Implementation started
- [x] Implementation complete
- [x] Verification evidence recorded (`docs/evidence/verify-2026-12-07-092128.log`; format, lint, typecheck, build pass)
- [x] Test evidence recorded (7 homepage tests pass)
- [x] Docs synced (`apps/www/README.md`, root README architecture)
- [ ] PR created (not requested)
