# Image Drag & Drop Insert

- Status: Draft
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

- [ ] Dropping one or more image files onto the window copies each into `<notesFolder>/assets/` (dir created if missing).
- [ ] A valid relative markdown image reference is inserted at the cursor in the active note.
- [ ] A note in a nested folder (e.g. `daily/`) yields a `../assets/...` relative path that renders correctly.
- [ ] A repeated/duplicate filename does not overwrite the existing file; the collision-safe rename is applied.
- [ ] Drag-over overlay appears while dragging over the window and disappears on leave or drop.
- [ ] Non-image files, folders, and drops with no active note are ignored without crashing.
- [ ] `Preview` renders the inserted relative-path image (sanitize does not strip `src`).
- [ ] Folder tree and git status refresh after a successful import.
- [ ] Existing keyboard shortcuts and editor behavior remain intact (full storybook suite passes).

## Implementation outline

1. Rust: add `import_image(source_path: String, dest_dir: String) -> Result<ImportedImage, String>` in `commands/file.rs` — extension allowlist, `fs::create_dir_all`, collision-safe file name, `fs::copy`, return `{ name, path }`.
2. Register the command in the `invoke_handler` in `src-tauri/src/lib.rs`.
3. Add `importImage(sourcePath, destDir)` to `tauri-api.ts` (snake_case → camel mapping handled by existing `toCamel`).
4. Add the `importImage` signature to `window.api` in `global.d.ts`.
5. New `src/lib/image-import.ts`: pure `relativeImagePath(noteDir, assetPath)` (string-based, both absolute) and `markdownImage(name, relativePath)`.
6. New `src/hooks/useImageDrop.ts`: subscribe to `getCurrentWebview().onDragDropEvent`; expose `isDragging` + `importDroppedImages(files: string[], destDir, noteDir)` returning inserted markdown snippets.
7. `MarkdownEditor`: accept `notesFolder` and `onImagesImported` props; render drag overlay; on drop call the hook and insert snippets at the cursor via the existing `editorView` + `wrapSelection`.
8. `App.tsx`: pass `folderPath`, `refreshTree`, and `refreshGitStatus`; wire `onImagesImported`.
9. Tests: unit tests for path helpers; storybook regression for Preview relative-image rendering; re-run full suite.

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

## Open questions

- Collision-safe naming scheme: timestamp suffix (`name-<yyyymmddHHMMSS>.ext`) proposed as default.
- Overlay copy text and whether images dropped with no active note should fall back to creating a new note.

## Progress checklist

- [ ] Plan reviewed
- [ ] Branch created
- [ ] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
