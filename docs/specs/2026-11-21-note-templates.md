# Spec: Note Templates Feature

**Date**: 2026-11-21  
**Status**: Draft  
**Author**: AI Assistant  
**Related**: —

---

## Overview

Add a template system for new notes. Templates are stored as Markdown files in a `.note-app/templates/` folder at the vault root (similar to Obsidian's `.obsidian/` folder). When the user presses `Cmd/Ctrl+N`, a modal dialog shows available templates; selecting one creates a new note with the template content applied, with `{{title}}` placeholder replaced by the note's title.

---

## Functional Requirements

### 1. Template Storage

- **Location**: `.note-app/templates/` directory at vault root
- **Format**: Each template is a `.md` file
- **Auto-creation**: Directory is created automatically when vault opens if it doesn't exist
- **Example structure**:
  ```
  vault/
  ├─ .note-app/
  │  └─ templates/
  │     ├─ default.md
  │     ├─ meeting.md
  │     └─ project.md
  ```

### 2. Template Listing (IPC)

- New IPC channel `templates:list` → returns `TemplateMeta[]`
- `TemplateMeta = { name: string; filename: string; content: string }`
- Reads all `.md` files from `.note-app/templates/`
- Returns empty array if directory doesn't exist or has no templates

### 3. Template Content Reading (IPC)

- New IPC channel `templates:read` → returns template content string
- Input: `filename: string` (sanitized, must be `.md` in templates dir)
- Security: path traversal prevented via `resolveWithinVault`

### 4. Template Selection Modal (Renderer)

- Triggered by `Cmd/Ctrl+N` (new keymap action `app.new-note-from-template`)
- Shows modal with:
  - List of templates (name from filename, preview of first 200 chars)
  - "Blank note" option (creates empty note)
  - Search/filter input (optional, nice-to-have)
  - Keyboard navigation (↑/↓, Enter to select, Esc to cancel)
- On selection: calls `createNote` with template content

### 5. Note Creation with Template

- Extend `note:create` IPC input to accept optional `content?: string`
- If `content` provided, use it as initial note body instead of empty string
- Apply placeholder replacement: `{{title}}` → note title (trimmed)
- If title is empty, `{{title}}` becomes empty string

### 6. Keymap Integration

- New action ID: `app.new-note-from-template`
- Default binding: `Mod+N` (replaces existing `app.new-note`)
- Existing `app.new-note` action kept for "blank note" (can be rebound)

### 7. Settings (Optional, Future)

- Template folder path configurable (default: `.note-app/templates`)
- Default template for `app.new-note` (blank) vs `app.new-note-from-template`

---

## Non-Functional Requirements

- **Security**: Template file reads must use `resolveWithinVault` to prevent path traversal
- **Performance**: Template listing cached until vault change event
- **Error handling**: Missing template directory → empty list (not error)
- **Backward compatibility**: Existing `createNote({})` still works (creates blank note)

---

## Acceptance Criteria

1. **AC1**: `.note-app/templates/` directory auto-created on vault open
2. **AC2**: `templates:list` returns all `.md` files in templates directory
3. **AC3**: `templates:read` returns file content for a given template
4. **AC4**: `Cmd/Ctrl+N` opens template selection modal
5. **AC5**: Selecting a template creates note with template content applied
6. **AC6**: `{{title}}` in template replaced with note title
7. **AC7**: "Blank note" option creates empty note (current behavior)
8. **AC8**: Esc key closes modal without creating note
9. **AC9**: Template list updates when `.note-app/templates/` changes (vault watcher)

---

## Out of Scope

- Template variables beyond `{{title}}` (e.g., `{{date}}`, `{{folder}}`)
- Per-folder templates
- Template editing UI (users edit `.md` files directly)
- Template categories/tags
- Sync of templates across devices (handled by vault sync)

---

## Technical Design

### Files to Modify/Create

**Main Process:**

- `src/main/vault/vault-repository.ts` — add `listTemplates`, `readTemplate`
- `src/main/index.ts` — add IPC handlers `templates:list`, `templates:read`
- `src/main/vault/vault-service.ts` — ensure `.note-app/templates/` created on vault open

**Preload:**

- `src/preload/index.ts` — expose `listTemplates`, `readTemplate` on `window.api`

**Renderer:**

- `src/renderer/src/components/ui/TemplateSelector/TemplateSelector.tsx` — new modal component
- `src/renderer/src/App.tsx` — integrate modal, add keymap action
- `src/renderer/src/hooks/useKeymapDispatcher.ts` — (no change, uses keymap catalog)
- `src/shared/keymap/keymap-catalog.ts` — add `app.new-note-from-template`

**Types:**

- `src/preload/index.d.ts` — add `TemplateMeta`, `listTemplates`, `readTemplate` types

---

## Implementation Order

1. **Main: Template FS ops** — `vault-repository.ts` helpers
2. **Main: IPC handlers** — `index.ts` channels
3. **Main: Vault service** — ensure templates dir on open
4. **Preload: API exposure** — `index.ts` + `index.d.ts`
5. **Renderer: TemplateSelector component** — modal UI
6. **Renderer: Keymap catalog** — new action
7. **Renderer: App integration** — modal trigger, note creation with template
8. **Tests** — unit tests for template FS ops, integration test for modal flow

---

## Risks & Mitigations

| Risk                                          | Mitigation                                                  |
| --------------------------------------------- | ----------------------------------------------------------- |
| Path traversal in `templates:read`            | Use `resolveWithinVault` + validate `.md` extension         |
| Large template directory slows modal          | Lazy-load content on selection; list only names initially   |
| Vault watcher doesn't detect template changes | Add `.note-app/templates/` to watcher paths                 |
| User has no templates → confusing modal       | Show "Blank note" as first option; hint to create templates |
