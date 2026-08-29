# Self-review report: image drag-drop insert

- Date: 2026-08-29
- Plan: docs/plans/active/2026-08-29-image-drag-drop-insert.md
- Reviewer: inline self-review (no `reviewer` subagent available; pipeline-internal fallback)
- Scope: full feature diff `ab77c12..HEAD` on `feat/image-drag-drop-insert`

## Evidence reviewed

- `git diff ab77c12..HEAD --stat` — 11 files, 477 insertions, 3 deletions
- `src-tauri/src/commands/file.rs` (`ImportImage` struct, `IMAGE_EXTENSIONS`, `unique_file_name`, `import_image`)
- `src-tauri/src/lib.rs` (command registration)
- `src/lib/tauri-api.ts` (`importImage` bridge — camelCase keys; Tauri auto-maps to snake_case)
- `src/hooks/useImageDrop.ts` (drag-drop subscription, overlay state, per-file import + snippet build)
- `src/lib/image-import.ts` (`relativeImagePath`, `markdownImage`) + `image-import.stories.tsx`
- `src/components/editor/MarkdownEditor/MarkdownEditor.tsx` (overlay + cursor insertion + preview-mode fallback)
- `src/App.tsx` (prop wiring, refresh callbacks)
- `src/components/editor/Preview/Preview.stories.tsx` (relative-image regression)

## Findings

| Severity | Area                    | Finding                                                                                                                                                                                                | Evidence                                             | Recommendation                                                                                                                             |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Medium   | correctness / edge-case | `markdownImage` only angle-bracketed destinations containing `\s<>`; CommonMark image destinations are also broken by `()` and `\\` (e.g. dropped `photo (1).png`)                                     | `markdownImage` regex before fix                     | **Fixed during review**: regex now `[\s<>()\\]`; added `markdownImage('photo', 'assets/photo (1).png')` story assertion. 65/65 tests pass. |
| Low      | edge-case               | Same-named source dropped twice within the same epoch-millisecond could reuse the same suffix and silently overwrite                                                                                   | `unique_file_name` millis suffix                     | Acceptable risk (human-scale drops); document only.                                                                                        |
| Low      | exception-handling      | In preview-only mode the fallback appends snippets at the end of the doc (no cursor exists); TS `activeNotePath` may be null-guarded correctly but the UI gives no indication the drop inserted at EOF | `MarkdownEditor.handleSnippetsReady` fallback branch | Accepted limitation, noted in plan; insertion-at-cursor works whenever the editor is mounted.                                              |
| Info     | security                | `.svg` is in the allowlist; SVGs can contain scripts                                                                                                                                                   | `src-tauri/src/commands/file.rs:36`                  | Safe in this path: sourced from user's own OS drop and rendered via `<img>` where scripts do not execute. No change.                       |
| Info     | security                | `import_image` copies basename only (`file_name()`), so no path traversal; dest is always `<notesFolder>/assets`                                                                                       | `import_image`                                       | No action.                                                                                                                                 |

## Positive notes

- No secrets, debug code, or commented-out code in the diff.
- Naming consistent with surrounding code (`file.rs`, `tauri-api.ts` conventions); new module `image-import.ts` is small and pure.
- Tauri-availability guard (`__TAURI_INTERNALS__`) keeps the hook safe in storybook/browser, which allowed pure-function unit tests and preview regression tests without a live Tauri runtime.
- `relativeImagePath` normalizes Windows separators, so the frontend math is OS-agnostic while the Rust layer does the actual copying.
- Error paths in `import_image` convert to `String` uniformly (matches existing commands) and the hook logs import failures without crashing the drop flow.

## Tech debt identified

| Debt item                                                                                                                     | Impact                                                                                                            | Why deferred                                                                       | Trigger to pay down                                               | Related plan/report          |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------- |
| `src/global.d.ts` + `src/env.d.ts` are gitignored local-only files that cannot exist in a task worktree until manually copied | Any worktree-based tsc run silently misses the `window.api` shape until reassembled; type errors can slip through | Pre-existing repo convention, out of scope for this feature                        | Commit them, or replace with a tracked `types`/`tsconfig` include | Implementation notes in plan |
| Runtime behavior (actual OS drag onto a built app, path copy, git refresh) not yet manually exercised                         | Manual evidence missing for AC1/AC8                                                                               | Requires building and launching the Tauri app; automated storybook coverage proven | Post-merge manual smoke test on macOS                             | Verify plan in plan          |

## Recommendation

- Merge: **merge with follow-ups** — no blocking findings; one correctness edge-case was fixed inline with test coverage.
- Follow-ups:
  - Manual macOS drop smoke test on the built app (copy to `assets/`, relative insert, duplicate rename, tree/git refresh).
  - Revisit whether `assets/` should be excluded from the folder tree (it currently also shows `.git`, `node_modules` etc.; assets will now appear — check note-tree noise).
