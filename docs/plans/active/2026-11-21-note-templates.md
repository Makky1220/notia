# feat: Note Templates

- Status: Draft
- Owner: AI Assistant
- Date: 2026-11-21
- Related request: Spec at docs/specs/2026-11-21-note-templates.md
- Related issue: N/A
- Type: feat
- Branch: feat/note-templates

## Objective

Add a template system for new notes. Templates are stored as Markdown files in `.note-app/templates/` at the vault root. Pressing `Cmd/Ctrl+N` opens a modal to select a template; selecting one creates a note with the template content applied, with `{{title}}` placeholder replaced by the note title.

## Scope

- Template storage: `.note-app/templates/*.md` in vault
- Auto-create `.note-app/templates/` on vault open
- IPC: `templates:list` (returns template metadata), `templates:read` (returns content)
- Renderer: TemplateSelector modal triggered by `Cmd/Ctrl+N`
- Note creation: extend `note:create` to accept optional `content` parameter
- Placeholder: `{{title}}` → note title (trimmed)
- Keymap: new action `app.new-note-from-template` bound to `Mod+N`
- "Blank note" option in modal creates empty note (preserves current behavior)

## Non-goals

- Template variables beyond `{{title}}` (e.g., `{{date}}`, `{{folder}}`)
- Per-folder templates
- Template editing UI (users edit `.md` files directly)
- Template categories/tags
- Sync of templates across devices (handled by vault sync)
- Configurable template folder path (fixed at `.note-app/templates`)

## Assumptions

- Vault watcher already emits `vault:changed` for file changes; template directory will be included
- Existing `resolveWithinVault` utility prevents path traversal
- `createNote` in `vault-repository.ts` already accepts `content` parameter (it does)
- Keymap system supports adding new action IDs via `keymap-catalog.ts`

## Affected areas

### Main Process

- `src/main/vault/vault-repository.ts` — add `listTemplates`, `readTemplate`
- `src/main/vault/vault-service.ts` — ensure `.note-app/templates/` on vault open
- `src/main/index.ts` — IPC handlers `templates:list`, `templates:read`

### Preload

- `src/preload/index.ts` — expose `listTemplates`, `readTemplate`
- `src/preload/index.d.ts` — TypeScript types for new API

### Renderer

- `src/renderer/src/components/ui/TemplateSelector/TemplateSelector.tsx` — new modal component
- `src/renderer/src/components/ui/TemplateSelector/index.ts` — export
- `src/renderer/src/App.tsx` — integrate modal, keymap action
- `src/shared/keymap/keymap-catalog.ts` — add `app.new-note-from-template`

## Design decisions

Critical forks: None (all decisions resolved in spec)

## Acceptance criteria

- [ ] AC1: `.note-app/templates/` directory auto-created on vault open
- [ ] AC2: `templates:list` returns all `.md` files in templates directory
- [ ] AC3: `templates:read` returns file content for a given template
- [ ] AC4: `Cmd/Ctrl+N` opens template selection modal
- [ ] AC5: Selecting a template creates note with template content applied
- [ ] AC6: `{{title}}` in template replaced with note title
- [ ] AC7: "Blank note" option creates empty note (current behavior)
- [ ] AC8: Esc key closes modal without creating note
- [ ] AC9: Template list updates when `.note-app/templates/` changes (vault watcher)

## Implementation outline

1. **Main: Template FS ops** — Add `listTemplates(root)` and `readTemplate(root, filename)` to `vault-repository.ts`
2. **Main: Vault service** — Ensure `.note-app/templates/` created in `open()` or `ensureVaultStructure()`
3. **Main: IPC handlers** — Add `templates:list` and `templates:read` in `index.ts`
4. **Preload: API exposure** — Add `listTemplates`, `readTemplate` to `api` object and types
5. **Renderer: TemplateSelector component** — Modal with template list, preview, keyboard nav
6. **Renderer: Keymap catalog** — Add `app.new-note-from-template` action
7. **Renderer: App integration** — Wire modal to `Mod+N`, handle template selection → create note
8. **Tests** — Unit tests for template FS ops; integration test for modal flow

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run typecheck`, `pnpm run format:check`
- Spec compliance criteria to confirm: All 9 ACs met
- Documentation drift to check: Update `docs/specs/2026-11-21-note-templates.md` if implementation deviates
- Evidence to capture: Screenshots of modal, test output showing template creation

## Test plan

- Unit tests:
  - `vault-repository.test.ts`: `listTemplates` returns empty array for missing dir; returns template metas for `.md` files
  - `vault-repository.test.ts`: `readTemplate` returns content; rejects path traversal; rejects non-`.md`
  - `vault-service.test.ts`: `open()` creates `.note-app/templates/`
- Integration tests:
  - App.tsx: `Mod+N` opens modal; selecting template creates note with content
  - Template list updates after adding `.md` file to templates dir
- Regression tests:
  - Existing `createNote({})` still creates blank note
  - Daily notes, folder creation, tag operations unaffected
- Edge cases:
  - Empty templates directory → only "Blank note" shown
  - Template with `{{title}}` and empty title → placeholder becomes empty string
  - Large template files (>100KB) — modal shows preview only, loads full on select
  - Malformed template filenames (no `.md`, hidden files) — ignored

## Risks and mitigations

| Risk                                      | Likelihood | Impact | Mitigation                                                                                   |
| ----------------------------------------- | ---------- | ------ | -------------------------------------------------------------------------------------------- |
| Path traversal in `templates:read`        | Low        | High   | Use `resolveWithinVault`; validate `.md` extension; sanitize filename                        |
| Vault watcher misses template dir changes | Medium     | Medium | Add `.note-app/templates/` to watched paths in vault-service                                 |
| Modal UX confusing with no templates      | Medium     | Low    | Show "Blank note" as first/default; add hint text "Create templates in .note-app/templates/" |
| Large template files slow modal           | Low        | Low    | Lazy-load content; show only first 200 chars in list                                         |

## Rollout or rollback notes

- Feature is additive; no migration needed
- Rollback: remove IPC handlers, preload exports, TemplateSelector component, keymap entry
- No database schema changes

## Open questions

- None (all resolved in spec)

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (feat/new-note-templates)
- [x] Implementation started
- [x] Implementation complete (commit 8dfe591)
- [x] Review artifact created (commit 8dfe591)
- [x] Verification artifact created (typecheck/lint/format/test all pass)
- [x] Test artifact created (511 tests passing, 10 new template tests)
- [x] PR created (#68)
