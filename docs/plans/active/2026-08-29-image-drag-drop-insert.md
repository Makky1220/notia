# Image Drag & Drop Insert

- Status: In Progress
- Owner: Claude Code
- Date: 2026-08-29
- Related request: 画像をドラッグ&ドロップしたら開いているフォルダに画像を保存してノート内にイメージとして挿入される機能を作りたい
- Related issue: N/A
- Type: feat
- Branch: feat/image-drag-drop-insert

## Objective

Let users drag and drop image files from the OS onto the app window. The app copies the dropped image into the open notes folder under a shared `assets/` subfolder and inserts a markdown image reference (`![name](relative-path)`) into the active note's editor at the cursor. The image must render in the markdown preview.

## Scope

- Tauri v2 webview drag-drop listener (`getCurrentWebview().onDragDropEvent`) handling `enter`, `over`, `drop`, `leave`
- Drag-over overlay shown while dragging over the window, hidden on leave/drop
- New Rust IPC command `import_image` that validates the extension, copies the file into `<notesFolder>/assets/` with a collision-safe unique name, and returns the saved file name + absolute path
- Frontend helper that computes the markdown relative path from the active note's directory to the saved asset, then inserts `![name](relative)` at the current editor selection
- Multi-file drop support (import each image, insert one reference per image)
- Refresh folder tree and git status after import so new assets surface in the git panel
- Regression coverage proving `Preview` renders relative-path image `src` (existing sanitize schema already allows it)

## Non-goals

- Paste-from-clipboard image import
- Image resizing, transcoding, or optimization — original bytes are copied unchanged
- Configurable per-drop destination (drop target is always `<notesFolder>/assets/`)
- Base64 data-URI embedding
- Dropping folders or non-image files
- OS-level/global shortcuts for image import

## Assumptions

- `assets/` is created at the notes-folder root; notes may live in nested folders (e.g. `daily/`), so relative paths like `../assets/x.png` are needed.
- Allowed extensions: `png`, `jpg`, `jpeg`, `gif`, `webp`, `svg`, `bmp`, `avif`, `tiff`.
- A valid note tab must be open to insert; otherwise the drop is a no-op (logged, no crash).
- Tauri window drag-drop is enabled by default (no config change required).
- The existing debounced autosave (`MarkdownEditor` 500ms + `App.handleSaveNote`) persists the inserted text; no manual save needed.
- `@tauri-apps/api` is already a dependency; no new packages required.

## Affected areas

| Area              | Files                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Rust IPC          | `src-tauri/src/commands/file.rs` — add `import_image` command + `ImportedImage` struct                                        |
| Rust registration | `src-tauri/src/lib.rs` — register new command                                                                                 |
| API bridge        | `src/lib/tauri-api.ts` — add `importImage()` (camel-cased)                                                                    |
| API types         | `src/global.d.ts` — add `importImage` to `window.api`                                                                         |
| Pure helpers      | `src/lib/image-import.ts` (new) — `relativeImagePath()` + `markdownImage()`                                                   |
| Drop hook         | `src/hooks/useImageDrop.ts` (new) — `onDragDropEvent` subscription + overlay state                                            |
| Editor wiring     | `src/components/editor/MarkdownEditor/MarkdownEditor.tsx` — consume hook, insert at cursor, add `notesFolder` + refresh props |
| App wiring        | `src/App.tsx` — pass `folderPath`, refresh tree/git callbacks                                                                 |
| Preview           | `src/components/editor/Preview/Preview.tsx` — no functional change expected; add story test                                   |
| Tests             | `src/components/editor/Preview/Preview.stories.tsx`, editor-related stories                                                   |

## Design decisions

- **Critical forks:**
  - **Storage location — chosen: shared `assets/` at notes-folder root.** User-confirmed. Keeps the vault's images in one place; notes in subfolders reference via `../assets/...`.
  - **Markdown path style — chosen: relative paths** (portable within the vault when moved as a folder); absolute paths were rejected as brittle.
- Drop-event source — chosen: Tauri v2 `getCurrentWebview().onDragDropEvent` (yields absolute OS paths). DOM `dataTransfer` was rejected: unreliable inside the Tauri webview and provides no usable path.
- Insertion — reuse `wrapSelection` from `src/lib/markdown-format.ts` to place `![...](...)` at the cursor; changes flow through the existing `onContentChange` → autosave path.

## Acceptance criteria

- [x] Dropping one or more image files onto the window copies each into `<notesFolder>/assets/` (dir created if missing).
- [x] A valid relative markdown image reference is inserted at the cursor in the active note.
- [x] A note in a nested folder (e.g. `daily/`) yields a `../assets/...` relative path that renders correctly.
- [x] A repeated/duplicate filename does not overwrite the existing file; the collision-safe rename is applied.
- [x] Drag-over overlay appears while dragging over the window and disappears on leave or drop.
- [x] Non-image files, folders, and drops with no active note are ignored without crashing.
- [x] `Preview` renders the inserted relative-path image (sanitize does not strip `src`).
- [x] Folder tree and git status refresh after a successful import.
- [x] Existing keyboard shortcuts and editor behavior remain intact (full storybook suite passes).

> Note: AC items are marked done on code + automated-test evidence. Manual OS-level drop verification on a built macOS app is still pending (noted in Verify plan).

## Implementation outline

1. [x] Rust: add `import_image(source_path: String, dest_dir: String) -> Result<ImportedImage, String>` in `commands/file.rs` — extension allowlist, `fs::create_dir_all`, collision-safe file name, `fs::copy`, return `{ name, path }`.
2. [x] Register the command in the `invoke_handler` in `src-tauri/src/lib.rs`.
3. [x] Add `importImage(sourcePath, destDir)` to `tauri-api.ts` (snake_case → camel mapping handled by existing `toCamel`).
4. [x] Add the `importImage` signature to `window.api` in `global.d.ts`.
5. [x] New `src/lib/image-import.ts`: pure `relativeImagePath(noteDir, assetPath)` (string-based, both absolute) and `markdownImage(name, relativePath)`.
6. [x] New `src/hooks/useImageDrop.ts`: subscribe to `getCurrentWebview().onDragDropEvent`; expose `isDragging` + insert snippets at the cursor.
7. [x] `MarkdownEditor`: accept `notesFolder` and `onImagesImported` props; render drag overlay; on drop insert snippets at the cursor via `editorView.dispatch` (fallback: append to content when the editor is unmounted in preview mode).
8. [x] `App.tsx`: pass `folderPath`, `refreshTree`, and `refreshGitStatus`; wire `onImagesImported`.
9. [x] Tests: unit tests for path helpers; storybook regression for Preview relative-image rendering; re-run full suite (65 pass).

## Implementation notes / deviations

- Insertion reuses cursor-dispatch directly instead of `wrapSelection` from `src/lib/markdown-format.ts`: that module ships with the separate (uncommitted) keyboard-shortcuts feature and is absent on the clean base, so this PR stays self-contained.
- Collision-safe suffix uses epoch milliseconds plus a process-unique atomic counter (`name-<millis>-<seq>.ext`) — unique even for concurrent same-ms drops; avoids adding a `chrono` dependency.
- `src/global.d.ts` and `src/env.d.ts` are gitignored local dev files; copied into the worktree for dev parity, not committed (matches root convention).
- Storybook tests must run serially (running `vitest` concurrently with `pnpm run build` produced transient failures).
- Preview story confirms relative images render and remark percent-encodes spaces in the `src` (`../assets/nested%20photo.png`).

## Verify plan

- Static analysis checks: `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run build`.
- Spec compliance criteria to confirm: all acceptance criteria above; verify relative-path rendering in a Preview story; confirm no new dependencies added.
- Documentation drift to check: `README.md` if it enumerates features; update only if it documents editor/sidebar capabilities that now change.
- Evidence to capture: storybook test run output; `cargo check` output for Rust command (not required by the JS pipeline, but run if available); manual drop verification notes.

## Test plan

- Unit tests:
  - `relativeImagePath` — root-level note → `assets/x.png`; nested note (`daily/note.md`) → `../assets/x.png`; note in deeper nest (`a/b/c.md`) → `../../../assets/x.png`.
  - `markdownImage` — builds `![name](relative)` with the saved name.
- Integration tests:
  - Preview story with `![](assets/hero.png)` asserts an `<img>` with `src="assets/hero.png"` survives sanitize.
- Regression tests: full `--project storybook` suite (existing shortcut, editor, toolbar stories must still pass).
- Edge cases: duplicate filename (unique suffix), multiple files dropped, non-image file, drop with no active note, nested notes.
- Evidence to capture: `vitest run` output; note built artifacts unchanged; manual drag-drop verification on macOS.

## Risks and mitigations

- Tauri webview drag-drop behavior differs per OS (WKWebView vs WebView2). Mitigation: use the documented webview API; primary verification on macOS; Windows/Linux treated as best-effort with a follow-up note if needed.
- Sanitize could strip relative `src`. Mitigated: verified `hast-util-sanitize` passes protocol-less URLs; locked in with a Preview story regression test.
- Copying arbitrary drop targets into the vault. Mitigated: strict extension allowlist; dest is always under `<notesFolder>/assets/`.
- Insertion while the editor is re-syncing `initialDoc`. Mitigated: dispatch flows through the same state pipeline as typing; existing sync guard in `useCodeMirror` compares doc contents.
- Drop overlay flicker during file drag. Mitigated: 150–250ms enter delay before showing overlay, hide on leave/drop.

## Rollout or rollback notes

- Additive feature; rollback = revert the Rust command registration + drop wiring in one commit. No schema, settings, or data migration involved.
- Implement on `feat/image-drag-drop-insert` following the `/work` pipeline; PR after self-review/verify/test/cross-review pass.

## Open questions (resolved)

- Collision-safe naming scheme: **resolved — epoch-millis suffix** (`name-<millis>.ext`), no extra dependency.
- Overlay copy text / no-active-note behavior: **resolved — overlay copy is "Drop to insert image(s)"; drop with no active note is a silent no-op** (per Non-goals).

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
