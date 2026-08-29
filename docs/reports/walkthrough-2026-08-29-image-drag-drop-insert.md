# Walkthrough: image drag-drop insert

- Date: 2026-08-29
- Plan: docs/plans/archive/feat-image-drag-drop-insert.md (pre-archive: docs/plans/active/2026-08-29-image-drag-drop-insert.md)
- Author: pipeline-internal (inline implementation on `feat/image-drag-drop-insert`)

## What changed

Dropping image file(s) from the OS onto the app window now copies each into
`<notesFolder>/assets/` (created on demand) with a collision-safe name and
inserts a relative markdown reference (`![name](assets/x.png)` /
`![name](../assets/x.png)` for nested notes) at the cursor of the active note.
The image renders in the markdown preview; the folder tree and git status
refresh after import. 17 files, ~700 insertions.

## Key files to read first

- `src-tauri/src/commands/file.rs` — `ImportedImage`, `unique_file_name`, `import_image` (the IPC boundary)
- `src/hooks/useImageDrop.ts` — `onDragDropEvent` subscription, overlay state, drop handler
- `src/lib/image-import.ts` — pure helpers `relativeImagePath` / `markdownImage`
- `src/components/editor/MarkdownEditor/MarkdownEditor.tsx` — cursor insertion + overlay

## Main control flow

1. `getCurrentWebview().onDragDropEvent` yields `enter`/`over`/`leave`/`drop`
   (`useImageDrop`). A 100ms enter timer shows the overlay; `leave`/`drop` hide it.
2. On `drop`, the hook calls `window.api.importImage(path, <notesFolder>/assets)`
   per dropped file. The Rust `import_image` command whitelists extensions,
   verifies it is a file, creates the dest dir, and copies with a unique name.
3. The hook builds `![name](relative)` from the saved absolute path via the pure
   helpers, then hands the snippets to `MarkdownEditor.handleSnippetsReady`.
4. `handleSnippetsReady` dispatches each snippet into the CodeMirror view at the
   selection (or, in preview-only mode where the editor is unmounted, appends to
   the doc content). The existing `onContentChange` → 500ms autosave path persists.
5. `App.tsx` refreshes the sidebar tree and git status via `onImagesImported`.

## Risky code paths

- **Collision naming**: millis + per-process `AtomicU64` suffix is unique even for
  concurrent same-ms drops (fix from cross-review finding 1).
- **Markdown destination encoding**: `markdownImage` wraps destinations in angle
  brackets for spaces/parens/backslashes; remark then percent-encodes spaces when
  rendering — the `Preview` regression story locks this in.
- **Non-Tauri environments**: the hook guards on `window.__TAURI_INTERNALS__`, so
  storybook/browser tests exercise helpers and preview rendering without a runtime.

## What a human reviewer should pay special attention to

- Extension allowlist semantics (`.svg` intentionally included; safe under `<img>`).
- Preview-mode drop appends at EOF with no user feedback (accepted limitation).
- `assets/` will now appear in the sidebar tree (follow-up; exclude list untouched).

## Known limitations

- OS-level drag-drop behavior only manually verified on macOS is pending (built app).
- No automated E2E for the native drop event.
- Windows/Linux webview drag-drop treated as best-effort (WKWebView vs WebView2).