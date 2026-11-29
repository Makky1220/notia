# Review report: Command Palette (review fixes round 2)

- Date: 2026-11-25
- Plan: `docs/plans/archive/2026-11-24-command-palette.md`
- Reviewer: AI Assistant (inline, work skill fallback)
- Scope: Command palette fourth review fixes addressing PR #69 re-review comments (items 1–3).

## Evidence reviewed

- PR #69 re-review comments by Makky1220 (OWNER), submitted 2026-11-25 09:52
- `docs/plans/archive/2026-11-24-command-palette.md`
- `apps/electron-vite/src/renderer/src/components/ui/CommandPalette/*.tsx / *.ts / *.stories.tsx`
- `apps/electron-vite/src/renderer/src/lib/command-registry.ts` (+ test)
- `apps/electron-vite/src/renderer/src/App.tsx` diff
- `docs/evidence/verify-2026-11-25-103820.log`

## Findings

| Severity | Area | Finding                                                                                                                                                                                     | Evidence    | Recommendation |
| -------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------- |
| (none)   | —    | No CRITICAL findings. All re-review items addressed; lint reports only pre-existing `react(set-state-in-effect)` warnings consistent with existing `TemplateSelector` / `App.tsx` patterns. | lint output | None           |

## Positive notes

- **Item 1 (Tab regression):** Focus trap now queries focusable elements from the modal's parent element (close button + filter input), not from `listRef` (command list items are `tabIndex={-1}` and were excluded, yielding 0 items). Tab now cycles correctly.
- **Item 2 (Focus not restored on Enter/click):** New `handleSelect` wrapper runs `onSelect(command)` then restores focus to the pre-palette element via `setTimeout(..., 0)`. Used by both Enter and click handlers.
- **Item 3 (IME ↑↓):** `ArrowUp`/`ArrowDown`/`Enter` are ignored while composing (`e.nativeEvent.isComposing`), so IME conversion navigation is no longer stolen by the palette.
- **Item 4 (Duplicate commands / wrong description):** `app.new-note-from-template` removed from `COMMAND_DISPLAY_ORDER` (it was a duplicate of `app.new-note`, both opening the template selector). `app.new-note` description updated to "Open template selector to create a new note" matching actual behaviour.
- **Item 5 (Comment/implementation mismatch):** `buildCommandRegistry` now skips ids missing from the keymap catalog instead of using `byId.get(id)!`; comment and implementation are aligned.
- **Item 1 (Hardcoded `app.search-notes`):** Added `skipFocusRestore?: boolean` to the `Command`/`CommandDefinition` interface and a `commandSkipFocusRestore` record in `command-registry.ts`. `app.search-notes` now gets `skipFocusRestore: true` from the registry instead of being hardcoded in `CommandPalette.handleSelect`. `handleSelect` checks `command.skipFocusRestore` instead of `command.id === 'app.search-notes'`.
- **Item 2 (Escape while composing):** `Escape` is now ignored while composing (`e.nativeEvent.isComposing`), so confirming/cancelling Japanese input does not accidentally close the palette.
- **Item 3 (Test name):** Renamed `command-registry.test.ts` test to `skips ids missing from the keymap catalog` to match implementation.
- **Item 3 (Plan file duplication):** `docs/plans/active/2026-11-24-command-palette.md` has already been removed; only `docs/plans/archive/2026-11-24-command-palette.md` remains.
- UI text is in English for app-wide consistency.

## Coverage gaps

- No DOM/rendering test for `CommandPalette` (no `react-dom`/`jsdom` at unit test runtime); component behavior covered by code review + typecheck.
- No integration test for the full open → select → execute flow through `App.tsx`.

## Recommendation

- Merge: yes (all re-review fixes applied)
- Follow-ups: add editor-scoped commands to the palette; fuzzy search; command categories/grouping; e2e test for palette flow.
