# Verify report: image drag-drop insert

- Date: 2026-08-29
- Plan: docs/plans/active/2026-08-29-image-drag-drop-insert.md
- Verifier: inline verify (no `verifier` subagent available; pipeline-internal fallback)
- Branch: feat/image-drag-drop-insert
- Scope: spec compliance + static analysis + documentation drift

## Spec compliance

| Acceptance criterion                                          | Status                                            | Evidence                                                                                                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Drop copies images into `<notesFolder>/assets/` (dir created) | verified (code) / likely-but-unverified (runtime) | `import_image` in `src-tauri/src/commands/file.rs` (`create_dir_all` + `fs::copy`); `cargo check` passed. OS-level manual drop not run (requires built app). |
| Relative markdown reference inserted at cursor                | verified (code) / likely-but-unverified (runtime) | `MarkdownEditor.handleSnippetsReady` dispatches into `editorView` at selection; preview-mode fallback appends.                                               |
| Nested note yields `../assets/...` and renders                | verified                                          | `relativeImagePath` unit assertions in `image-import.stories.tsx` (daily/, a/b/c).                                                                           |
| Duplicate filename collision-safe                             | verified (code)                                   | `unique_file_name` millis suffix; no overwrite unless same ms. Runtime rename not manually exercised.                                                        |
| Drag-over overlay appears/disappears                          | verified (code) / likely-but-unverified (runtime) | `useImageDrop` `isDragging` + MarkdownEditor overlay; 100ms enter delay guards flicker.                                                                      |
| Non-images, folders, no-note drops ignored                    | verified                                          | Rust ext allowlist + `is_file` + frontend `enabled`/`activeNotePath` guards; errors logged, no crash.                                                        |
| Preview renders relative-path image                           | verified                                          | `Preview` story `RelativeImage` passes; `hast-util-sanitize` retains protocol-less `src`.                                                                    |
| Tree + git status refresh after import                        | verified (code) / likely-but-unverified (runtime) | `App.tsx` `onImagesImported` → `refreshTree()` + `refreshGitStatus()`.                                                                                       |
| Existing shortcuts/editor behavior intact                     | verified                                          | Full storybook suite 65/65 passed (editor, toolbar, preview stories).                                                                                        |

## Static analysis

| Check            | Result | Evidence                                   |
| ---------------- | ------ | ------------------------------------------ |
| `oxfmt --check`  | pass   | all 242 files formatted                    |
| `oxlint`         | pass   | no findings                                |
| `tsc --noEmit`   | pass   | incl. `window.api.importImage` typing      |
| `pnpm run build` | pass   | rolldown emit OK (only chunk-size warning) |
| `cargo check`    | pass   | dev profile, no errors                     |

Raw static output: `docs/evidence/verify-2026-08-29-045111.log`.

## Documentation drift

- `README.md` is a vanilla Vite template and does not enumerate editor/sidebar features — no update needed.
- Plan updated with AC checkmarks, implementation notes/deviations, resolved open questions.
- Self-review report + tech-debt entry recorded.

## Coverage gaps

- **Manual OS-level E2E on built macOS app is the only unverified surface** (data-URI drag actually copies, overlay timing, duplicate rename, tree/git refresh). Not blockable here; flagged as post-merge smoke test.
- No dedicated `test` npm script exists (typescript verifier prints "Skipping test"); storybook suite invoked explicitly via `vitest run --project storybook` in `/test`.

## Verdict

- **PASS** — all acceptance criteria verified at code + automated-test level; static analysis clean.
- Remaining gap: runtime manual smoke test (post-merge) as recorded above.
