# feat: Command Palette

- Status: Draft
- Owner: Claude Code
- Date: 2026-11-24
- Related request: User request: "ノートアプリのコマンドパレットを作りたいです" (UI language changed to English)
- Related issue: N/A
- Type: feat
- Branch: Makky1220/feat/command-palette (current task worktree; HEAD == main @ 46f3110)

## Objective

Add a command palette to the note app so users can discover and run app commands from a searchable, keyboard-navigable UI. The palette is opened with a global keyboard shortcut, lists available commands with their keybindings, filters as the user types, and executes the selected command.

## Scope

- New `app.command-palette` keymap action bound to a global shortcut (decision made — `mod+p`)
- New `CommandPalette` renderer component (modal/dialog) with:
  - Search/filter input that narrows commands by label/description/keybinding
  - Keyboard navigation (ArrowUp/Down, Enter to select, Escape to close)
  - Command list showing label, description, and keybinding hint
- Command registry in `App.tsx` mapping command ids to existing app actions (`handleCreateNote`, `handleSaveNote`, `openNote`, `setIsSettingsOpen`, etc.)
- Integration into `App.tsx`: toggle `isCommandPaletteOpen` state, render `CommandPalette`
- Unit tests for filtering and keyboard navigation; integration test for open → select → execute flow

## Non-goals

- Editor-scoped commands (bold, italic, insert link, etc.) requiring an active CodeMirror editor — these can be added in a follow-up
- Command palette over the main process (all command handlers live in renderer; IPC via existing `window.api`)
- Customizable/recordable shortcuts from UI (shortcut is fixed via keymap catalog default)
- Fuzzy search (plain substring match is sufficient for MVP)
- Command grouping/categories (flat list is sufficient for MVP)

## Assumptions

- Existing keymap infrastructure (`resolveKeymap`, `useKeymapDispatcher`, `KEYMAP_ACTIONS`) can be extended with a new app-scoped action
- Existing `window.api` methods (`getTree`, `createNote`, `saveNote`, `openNote`-equivalent via `readNote`, `searchNotes`, `updateSettings`, etc.) are sufficient; no new IPC handlers needed
- Current worktree is at `main`'s commit (`46f3110`) with a clean tree, satisfying "task worktree from clean default branch"

## Affected areas

### Renderer

- `src/renderer/src/components/ui/CommandPalette/CommandPalette.tsx` — new component
- `src/renderer/src/components/ui/CommandPalette/command-palette.ts` — pure helpers (filter/nav)
- `src/renderer/src/components/ui/CommandPalette/index.ts` — export
- `src/renderer/src/App.tsx` — state, registry, integration, keymap action
- `src/shared/keymap/keymap-catalog.ts` — add `app.command-palette` action

### Tests

- `src/renderer/src/components/ui/CommandPalette/CommandPalette.test.ts` — filtering + keyboard nav
- App-level integration coverage via existing App tests or a new test file

## Design decisions

### Keyboard shortcut to open the palette: `mod+p` (Cmd+P / Ctrl+P)

| Option     | Shortcut                                   | Pros                                                                                | Cons                                                                                |
| ---------- | ------------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| A (Chosen) | `mod+p` (Cmd+P / Ctrl+P)                   | Classic "go to anything"/command palette shortcut; free in keymap catalog; familiar | None significant                                                                    |
| B          | `mod+shift+p` (Cmd+Shift+P / Ctrl+Shift+P) | VS Code command palette convention; free in catalog                                 | Slightly less universal than `mod+p`                                                |
| C          | `mod+k` (Cmd+K / Ctrl+K)                   | Very common for command palettes                                                    | **CONFLICTS** with `editor.insert-link` (`mod+k`); reassigning is a breaking change |

**Decision: Option A (`mod+p`).** User selected `mod+p`. `defaultCombo: 'mod+p'` added to `keymap-catalog.ts` for `app.command-palette`.

## Acceptance criteria

- [x] AC1: Pressing the configured shortcut opens the command palette; pressing Escape closes it
- [x] AC2: Palette lists app commands with label, description, and keybinding
- [x] AC3: Typing in the search input filters commands by label/description/keybinding
- [x] AC4: ArrowUp/Down moves selection; Enter executes the selected command and closes the palette
- [x] AC5: Selecting "New blank note" creates a note and opens it
- [x] AC6: Selecting "Open settings" opens the settings modal
- [x] AC7: Selecting "Save note" saves the active note (no-op/no error when no active note)
- [x] AC8: `pnpm run lint`, `pnpm run typecheck`, `pnpm run format:check`, `pnpm run test` all pass

## Implementation outline

1. **Keymap catalog** — Add `app.command-palette` action to `KEYMAP_ACTIONS` with shortcut `mod+p`
2. **CommandPalette component** — Modal with search input, command list, keyboard navigation, a11y (role="dialog", aria-modal)
3. **Command registry** — In `App.tsx`, define command definitions (id, label, desc, keybinding, handler) reusing existing handlers
4. **App integration** — `isCommandPaletteOpen` state, shortcut handler via keymap actions, render `CommandPalette`
5. **Tests** — Unit tests for filter/nav; integration test for open → select → execute
6. **Verify** — lint, typecheck, format:check, test

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run typecheck`, `pnpm run format:check`
- Spec compliance criteria to confirm: All ACs met
- Documentation drift to check: No existing docs describe command palette; none to drift
- Evidence to capture: Test output, screenshot of palette (optional)

## Test plan

- Unit tests:
  - `CommandPalette.test.ts`: filters commands by substring (case-insensitive)
  - `CommandPalette.test.ts`: ArrowDown/ArrowUp moves selection, clamps at boundaries
  - `CommandPalette.test.ts`: Enter executes selected command and closes; Escape closes without executing
- Integration tests:
  - App: shortcut opens palette; selecting a command executes the corresponding handler (e.g., creates note, opens settings)
- Regression tests:
  - Existing keymap actions (`app.new-note`, `app.save-note`, etc.) unaffected
  - TemplateSelector, ContextMenu, search-notes unaffected
- Edge cases:
  - Empty query shows all commands
  - Query with no matches shows empty state
  - Selecting first/last item via keyboard clamps correctly
  - Opening palette while another modal (settings, template selector) is open — palette renders on top

## Risks and mitigations

| Risk                                                                           | Likelihood | Impact | Mitigation                                                                      |
| ------------------------------------------------------------------------------ | ---------- | ------ | ------------------------------------------------------------------------------- |
| Shortcut conflicts with existing binding                                       | Low        | High   | Verify against `KEYMAP_ACTIONS` before finalizing; chosen shortcut must be free |
| Command handler runs when preconditions unmet (e.g., save with no active note) | Medium     | Medium | Handlers guard internally (no-op or early return); flash status on failure      |
| Palette traps focus / blocks app when open                                     | Low        | Medium | Escape closes; click-outside not required for modal; restore focus after close  |

## Rollout or rollback notes

- Feature is additive; no migration or schema changes
- Rollback: remove `CommandPalette` component, keymap catalog entry, App.tsx integration
- No database changes

## Open questions

- Whether palette should be openable while settings/template modal is open (default: allow, palette renders on top)

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (current: Makky1220/feat/command-palette, HEAD == main @ 46f3110)
- [x] Implementation started
- [x] Implementation complete (CommandPalette component + keymap integration)
- [x] Review artifact created (inline self-review; diff reviewed before commit)
- [x] Verification artifact created (docs/evidence/verify-2026-11-24-081850.log; lint/typecheck/format/test all pass)
- [x] Test artifact created (CommandPalette unit tests: filterCommands + moveSelection; 520 tests pass)
- [ ] PR created
