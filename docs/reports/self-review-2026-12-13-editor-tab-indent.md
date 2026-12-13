# Self-review report: **Tab indentation in the editor**

- Date: 2026-12-13
- Plan: Add `indentWithTab` to the CodeMirror keymap so Tab inserts indentation
- Reviewer: self (implementing agent)
- Scope: `apps/electron-vite/src/renderer/src/hooks/useCodeMirror.ts` and `apps/electron-vite/src/renderer/src/components/editor/Editor/Editor.stories.tsx`

## Evidence reviewed

- `git diff` of the working tree / last commit (`ae4502f feat(editor): insert indentation when pressing Tab key`)
- `useCodeMirror.ts` extension list at editor state creation
- `Editor.stories.tsx` `TabIndent` story and its play block

## Findings

| Severity | Area | Finding | Evidence | Recommendation |
| -------- | ---- | ------- | -------- | -------------- |

No findings. The diff is a minimal, scoped change:
- `useCodeMirror.ts`: added `indentWithTab` to the `@codemirror/commands` import and inserted it into `keymap.of([...defaultKeymap, indentWithTab, ...historyKeymap])`. No other extensions or logic changed.
- `Editor.stories.tsx`: added one `TabIndent` story covering single-line indent, `Shift+Tab` dedent, and multi-line selection indent using the same `userEvent` / `EditorView` pattern as the existing stories.

No unnecessary changes, typos, debug code, secrets, exception-handling gaps, or security concerns.

## Positive notes

- The change reuses CodeMirror's built-in `indentWithTab` (`{ key: "Tab", run: indentMore, shift: indentLess }`) instead of a custom handler, so behavior matches CodeMirror conventions and `indentUnit` (default 2 spaces).
- Story follows the established play pattern (`within(canvasElement).getByRole('textbox')`, `userEvent.keyboard`, `view.state.doc` assertions) used by `EmojiCompletion`, `LivePreviewTaskCheckbox`, etc.

## Tech debt identified

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| Tab no longer moves focus out of the editor | A11y / navigation | CodeMirror's default tab-focus behavior is intentionally suppressed; matches Obsidian-like editors | If users request focus-out via Tab, add a `toggleTabFocusMode` escape hatch | `docs/reports/self-review-2026-12-13-editor-tab-indent.md` |

_(No rows appended to `docs/tech-debt/` since no code-level debt was introduced.)_

## Recommendation

- Merge: yes
- Follow-ups: none required for this change
