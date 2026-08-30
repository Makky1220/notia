# Cross-review triage report: image drag-drop insert

- Date: 2026-08-29
- Plan: docs/plans/active/2026-08-29-image-drag-drop-insert.md
- Base branch: main
- Driver: opencode
- Reviewer: opencode (separate `opencode run` subprocess, model `opencode/nemotron-3-ultra-free`)
- Triager: opencode (main context, inline)
- Self-review cross-ref: yes
- Cycle: 1/2
- Total reviewer findings: 5
- After triage: ACTION_REQUIRED=1, WORTH_CONSIDERING=3, DISMISSED=6

## Triage context

- Active plan: implementation notes, accepted limitations (preview-mode EOF fallback, manual macOS smoke pending)
- Self-review report: docs/reports/self-review-2026-08-29-image-drag-drop-insert.md
- Verify report: docs/reports/verify-2026-08-29-image-drag-drop-insert.md
- Implementation context summary: drop → `import_image` (ext allowlist, `file_name()` basename, `fs::copy`, millis suffix) → `relativeImagePath`/`markdownImage` pure helpers → cursor insert via `editorView.dispatch`; preview-mode fallback appends. Inputs all come from the app's own state (absolute paths from Tauri), so absoluteness of `notePath`/`assetPath` is guaranteed by contract.

## ACTION_REQUIRED

| #   | Reviewer finding                                                                                                                                                                                                     | Triage rationale                                                                                                                                                                                                                                                                                                          | Affected file(s)                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | MEDIUM — collision-safe suffix is epoch-millis only; two concurrent same-name `import_image` calls in the same millisecond reuse the same suffix and the second `fs::copy` silently overwrites the first (data loss) | Real correctness gap: Tauri sync commands can run concurrently on a thread pool, so a same-ms TOCTOU is possible and silent overwrite is high-impact. Fix is a one-line-equivalent Rust change (add a process-unique atomic counter to the suffix), fully covered by the existing flow — no frontend impact, no new deps. | `src-tauri/src/commands/file.rs:159-179` |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                                                                         | Triage rationale                                                                                                                                                                                                                 | Affected file(s)                                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 2   | MEDIUM — `relativeImagePath` (image-import.ts:4) has no input validation; a relative/malformed `notePath` would produce garbage segments | Real in principle, but both inputs are guaranteed absolute by the app's own state (Tauri absolute paths). Defensive validation is cheap and future-proofs reuse; worth a targeted guard (e.g., bail on empty/missing separator). | `src/lib/image-import.ts`                                 |
| 3   | LOW — preview-mode fallback appends at EOF with no user feedback                                                                         | Real UX gap, already recorded as an accepted limitation in plan + self-review. Fixing (toast, or disable drop in preview mode) expands scope; better as a follow-up than in this PR.                                             | `src/components/editor/MarkdownEditor/MarkdownEditor.tsx` |
| 4   | LOW/INFO — `assets/` folder will surface in the sidebar tree (exclude list lacks it)                                                     | Valid ergonomic concern; explicitly listed as a post-merge follow-up in self-review. Deferring keeps this PR scoped.                                                                                                             | `src-tauri/src/commands/file.rs:12`                       |

## DISMISSED

| #   | Reviewer finding                                                                                                                             | Dismissal reason                                                                                                                                                                                                       | Category           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 5   | LOW — 100ms overlay timer: reviewer claims the timeout callback still runs after `leave` because `clearTimeout` "does not prevent execution" | `clearTimeout` cancels the callback; on leave/drop the timer is cleared before firing. Finding is factually incorrect about the code.                                                                                  | false-positive     |
| 6   | LOW — `.svg` in allowlist; SVGs can embed scripts                                                                                            | Rendered exclusively via `<img>` (no `<object>`/inline embedding) where scripts never execute; sources are the user's own files via OS drop; removing svg would break a common legit drop. Defense-in-depth note only. | context-aware-safe |
| 7   | INFO — Windows/Linux drag-drop untested                                                                                                      | Pre-existing, documented limitation in plan risks + test report; macOS is the verified target for this PR.                                                                                                             | out-of-scope       |
| 8   | INFO — no automated E2E for `onDragDropEvent`                                                                                                | Requires native runtime; covered by unit helpers + preview regression; manual macOS smoke recorded as post-merge follow-up.                                                                                            | out-of-scope       |
| 9   | INFO — `global.d.ts`/`env.d.ts` gitignored                                                                                                   | Pre-existing repo quirk already documented in docs/tech-debt/2026-08-29-local-dts-worktree.md.                                                                                                                         | already-addressed  |
| 10  | INFO — storybook needs serial run (not concurrent with build)                                                                                | Already recorded as a run-hygiene note in plan + test report.                                                                                                                                                          | already-addressed  |

## Blind spots acknowledged (no action in this PR)

- Two-files-same-name drop is extraordinarily rare in practice (Finder renames), which is why severity is MEDIUM rather than HIGH despite the data-loss consequence — the atomic-counter fix removes the theoretical window entirely.

## Resolution (post-triage)

- Finding 1 (collision-suffix race): **confirmed fixed** in commit `fix(file): make import_image collision suffix concurrency-safe` (epoch-millis + `AtomicU64` sequence), `cargo check` clean. WORTH_CONSIDERING items 2–4 recorded as follow-ups, not in this PR.
