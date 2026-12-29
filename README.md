English | [日本語](README.ja.md)

# Notia

A Markdown note app built with Electron. Notes live as `.md` files inside a **local vault folder** chosen by the user — these files are the source of truth. SQLite (`node:sqlite` + FTS5 full-text search) acts as a derived index and settings cache. There is no cloud sync or account authentication.

## Storage

- Notes are saved as `.md` files in the selected vault folder. All metadata lives in **frontmatter** (`id` = UUID / `tags` / `created` / `updated` / `deleted`). The body is Markdown below the frontmatter
- Folders map to directories in the vault; **folder id = path relative to the vault root**. Empty folders are kept with `.gitkeep` (`rebuildVaultIndex` treats only directories with active notes or a `.gitkeep` as folders, including their ancestors)
- Dragging a note in the sidebar onto a folder row moves it there (the `.md` file and index move together; name clashes get a suffix like ` (2)`)
- Images are stored in `assets/` at the vault root. `assets/` is created lazily on first image insert, without `.gitkeep`. It is excluded from the note/folder index (not shown in the sidebar), but images are included in vault auto-commits
- SQLite lives at `app.getPath('userData')/notes.db` (WAL mode). `notes` / `folders` / `tags` / `note_tags` are a **derived index** rebuilt by vault scans (`rebuildVaultIndex` / file watching), so deleting the DB is recoverable from the vault
- Tags are a **flat** classification independent of folders. Tag changes are written back to `.md` frontmatter and the DB follows as an index. Tag ids are `tag:<lowercased name>`; `note_tags` ids are `${noteId}:${tagId}`
- Tag **display metadata** (color preset and manual order) is stored in `.notia/tags.json` in the vault. Frontmatter `tags` is the truth for which notes have which tags; the registry keeps colors and order. Corrupt JSON, unknown colors and duplicate ids are dropped on load, and writes are atomic (temp → rename). Index rebuilds don't prune the registry, so colors and order survive tags temporarily disappearing via external edits or git checkout. Registry entries for tags removed externally therefore remain (hidden from the list, restored if the tag is re-added; deleting a tag in the app removes it from the registry)
- Note bodies are full-text searchable via FTS5 (trigram tokenizer; queries under 3 characters fall back to LIKE)
- Settings (theme / font / plugin / keymap / `editor.livePreview` / **`vault.path`** / **`graph`**) are stored as JSON in the `local` row of the `settings` table (including `trash.retentionDays`, `graph.linkDistance` / `graph.gravity` and the vault path)
- Editing `.md` files in an external editor is picked up by the file watcher and reflected in the index (the app's own writes and changes inside `.git/` are echo-suppressed)
- Daily notes are created as `daily/YYYY-MM-DD.md` in the vault (from the Calendar tab)
- Deleted notes go to the **Trash** (sidebar Trash tab): soft delete (sets frontmatter `deleted`, keeps the file) → **restore** / **purge** (deletes file and rows) / **empty**. Deleting a folder sends its notes to the trash and removes its `.gitkeep` (files remain)

## Trash

- Soft delete sets `deleted` in frontmatter, keeps the `.md`, and shows it in the trash list. Restore removes `deleted` and returns it to the normal list
- Purge **physically deletes** the `.md` file and its `notes` / `note_tags` rows (irreversible). Orphaned `note_tags` rows and tags no longer on any note are cleaned up on tag edits and purge (`rebuildVaultIndex` does not prune the registry, to protect display metadata)
- The trash list shows only notes with `deleted` set that haven't been purged (ordered by deletion time)
- **Retention**: trashed notes older than `trash.retentionDays` (default 30 days) are purged automatically at startup (`sweepExpiredTrash`)
- Non-goals: per-folder trash/restore, editing/previewing in the trash, version history/diff UI

## Tags

- The tag list is a collapsible **Tags** section at the bottom of the note list in the `file` tab (above the footer), not a top tab. Its open state is saved in localStorage (collapsed by default). The header shows the tag count; expanded, it lists all tags with count badges, and right-clicking a row lets you rename, recolor, reorder or delete (new tags can't be added from the list)
- There is a tag-name search box and a sort selector (**Manual / Name / Notes / Recent**); the default is the registry's **manual order**. Tags not in the registry sort by name at the end
- Clicking tag rows multi-selects them. By default notes matching **any** selected tag are shown (**OR**); **Any / All** at the top switches to **AND**
- While filtering, the `file` tab's list is replaced by the tag filter results, with a "N tagged notes" bar and a clear button (`aria-label="Clear tag filter"`). During full-text search, tag filter and search results are **intersected by id**, with search snippets shown
- The tag context menu offers rename, color change, move up/down and delete. Colors are presets (red / orange / amber / green / teal / blue / violet / pink / gray); hex is resolved only at render time. In Manual order, rows can also be reordered by drag and drop
- The note editor has a chip row of the note's tags; × removes a tag. Next to the chips is an always-visible ghost input (`Add tag…`): type a name and press Enter to attach an existing tag (case-insensitive) or create and attach a new one. Unattached existing tags appear as suggestions while typing and can be clicked. Chip dots show tag colors. Changes are written back to frontmatter `tags`
- Tag names are compared case-insensitively, so renaming to an existing tag's name **merges** them (e.g. `work` → `Work`; the surviving tag's color and order win and the old registry entry is removed)
- Tags can only be added from the editor input (main handles reuse/creation and attaching in one operation, and reports "already attached" if applicable). Removal also passes only the target tag id as a diff to main. Tag edits, renames, deletes, colors, ordering and index rebuilds run sequentially per vault. Unused tags are removed automatically on tag edits and on purge, from both the DB `tags` rows and `.notia/tags.json`. Index rebuilds don't prune the registry, and registry entries without a DB row are hidden (colors/order survive temporary external removal and are restored when the tag returns; entries for tags removed externally remain). Changes under `.notia/` are excluded from index rebuilds and only emit a `vault:changed` notification
- Non-goals: nested/hierarchical tags, descriptions, pinning, `#tag` autocompletion, bulk tagging via drag and drop, a dedicated full-screen manager, persisting order/colors to settings, server sync

## Git autosave (version control without the cloud)

The sync/auth server layer has been **removed entirely**. Instead, vault changes are auto-committed with system git (push is out of scope for v1).

- The app debounces vault changes by 2.5 seconds and auto-commits with the message `chore: autosave <YYYY-MM-DD HH:mm:ss>` (compatible with the repo's Conventional Commits guard)
- On first use it runs `git init` (an existing git repository is respected as-is)
- If git isn't installed, commits are skipped; git availability is probed at startup (minimal UI notice)
- Only when no git author is configured, `user.name=Notia` / `user.email=notia@localhost` are used as a fallback
- Reviewing, staging, committing and browsing history are done in the in-app git management UI (below). Push / pull and branch operations are expected to happen outside the app (terminal / git GUI)

## Git management UI

- Manage vault changes from the sidebar's **`git`** tab (shown only for git-enabled vaults)
- **Changes list**: parses NUL-separated `git status --porcelain -z`, correctly showing non-ASCII paths (e.g. Japanese) and renames (source kept as `originalPath`). Staged (index) and unstaged (working tree) changes are distinguished
- **Stage / unstage / discard**: per file. Unstaging works even in repositories with no commits. Discard also handles untracked and newly staged files (irreversible)
- **Commit**: enter a message and commit only staged changes. Empty messages or nothing staged won't commit. Without a configured author, the same fallback identity as autosave is used
- **History and diff**: browse recent commits (default 50, max 1000, ISO 8601 dates) and per-file diffs (unstaged / staged)
- IPC (`git:status` / `git:log` / `git:diff` / `git:commit` / `git:stage` / `git:unstage` / `git:discard`) validates in the main process that paths are inside the vault (`isPathInVault`)
- Non-goals: push / pull / remote management, creating/switching branches, hunk-level staging, conflict resolution

## Migration (first launch)

- Pre-v1 SQLite notes (the `notes.db` from the old cloud-sync era) are **automatically exported to the vault** on first vault selection (preserving frontmatter `id` / `tags` / `deleted`). After export, the vault's `.md` files are authoritative
- The import button at the bottom of the sidebar can bring an existing Markdown folder into the vault (`importMarkdownIntoVault`). Export (`exportMarkdownDirectory`) remains as a helper that writes Markdown from the DB index

## Editor (live preview)

- The editor is built on CodeMirror 6 with Markdown syntax highlighting, emoji / slash-command completion and task checkboxes
- **Language-aware completion in code blocks**: inside fenced code blocks, completions for that language are shown. Languages whose CodeMirror package ships completions (HTML / CSS / JavaScript / TypeScript / JSX / TSX / Python / Go / Ruby / C# / Shell / SQL / XML / Kotlin / Dart / R, etc.) use built-in candidates; major languages without them (JSON / Rust / Java / C / C++ / PHP / YAML / TOML / Dockerfile / GraphQL / LaTeX / Swift / Mermaid) use the app's built-in keyword/snippet dictionaries. Type-aware or LSP completion and JSON Schema-based key completion are out of scope
- **Live preview**: the "Live preview" toggle in Settings → Editor renders Markdown in place while editing (off by default). Lines with the cursor or selection show raw syntax. Headings, emphasis, links, lists, quotes and task checkboxes are formatted; strikethrough and inline code get custom styles
- The setting is stored in `settings.editor.livePreview`. The toggle applies instantly via a `Compartment` without remounting the editor. It applies only to editor panes in editor / split mode; view mode and the split right-pane preview are unchanged
- **Code block language icons (preview)**: in the split right-pane preview, fenced code blocks get a header row with a language icon. Fences without a language and inline code get no header (`mermaid` renders as a diagram). Icons are simple-icons brand logos (`apps/electron-vite/src/renderer/src/lib/language-icons.ts`, added to devDependencies, bundling only needed icons) drawn in **the theme's primary text color shifted 20% toward black** (`color-mix(in srgb, var(--app-text-primary) 80%, #000)` — to keep logos from glowing in dark themes; measured contrast ≥ 3.24:1 across all 9 bundled themes), with no background chip or label (the language name is exposed only as `<title>` for tooltips and screen readers). Languages without logos (Java / C# / Shell / SQL, etc.) and unknown languages fall back to monogram text (`JV` / `FOO`, etc., at full `text-app-text-primary`). Not shown in live preview
- **Inserting and viewing images**: insert images by drag & drop into the editor, pasting from the clipboard (e.g. screenshots), or the toolbar image button / `Cmd+Shift+I` file picker (multi-select). Files are saved to `<vault>/assets/` as `name.png` (duplicates become `name (2).png`), and a vault-relative `![name](assets/name.png)` is inserted. Dropping an image already in the vault links its vault-relative path without copying. Supported: png / jpg / jpeg / gif / webp / avif / bmp / svg, up to 25 MiB per file. Images display inline in preview; click (or Enter / Space) opens a full-screen viewer (close with Esc / backdrop click / close button; focus returns to the image)
- Non-goals: inline rendering of images, math (KaTeX), Mermaid or tables in live preview (CodeMirror editing). These are shown in the split right-pane preview (images open in the full-screen viewer on click)
- Non-goals: rendering `[[wikilinks]]` as clickable links in the editor / preview. For now they are only visualized in the graph view

## Graph view

- The header toggle (lucide `Network`, `aria-label="Graph view"`, `aria-pressed` reflects state) switches the main area between the note view and the **graph view**. The default is the note (editor) view
- Edges come from **`[[wikilinks]]`** in note bodies. Supported forms: `[[target]]` / `[[target|label]]` / `[[target#section]]` / `![[target]]`, all treated the same
- Links are **derived and not stored**. The main process recomputes them from each note body (`notes.content`) on every read-only `graph:get` IPC request. Nothing is written to frontmatter or the SQLite schema; no schema changes or migrations (path resolution uses v5's `notes.rel_path`)
- Resolution (deterministic): (1) relative path match (ignoring trailing `.md`, case-insensitive) → (2) title match (case-insensitive). Multiple matches are narrowed by `rel_path` ascending → `id` ascending. Unresolved and self links are dropped (no ghost nodes), and multiple links between the same pair collapse into one undirected edge
- Code is excluded: `[[…]]` inside fenced code blocks (triple backticks or `~~~`) or inline code doesn't create edges. Fence detection only looks at fence markers at line start, so fences nested in list items aren't recognized and `[[…]]` inside them can become edges (accepted for now, since a proper fix needs a Markdown parser)
- Rendering uses **canvas + a custom force-directed layout**, with **no new dependencies**. Colors resolve from `--app-*` theme tokens and follow theme changes
- **Layout settings**: the Settings modal's **"Graph"** section has "Link distance" (0.1–2.0, step 0.05) and "Center gravity" (0–10, step 0.1) sliders. Larger link distance spreads linked notes apart; larger gravity pulls nodes toward the center. "Reset to defaults" restores 0.6 / 2.0. Changes apply immediately: the layout reheats (`reheatLayout`) and animates to a new equilibrium **keeping current node positions**. Values are saved in `graph.linkDistance` / `graph.gravity` of the `settings` row; defaults (0.6 / 2.0) reproduce the previous behavior
- Interaction: wheel to zoom (around the cursor) / drag background to pan / drag nodes to move / hover highlights the node and its neighbors (others dim) / click opens the note's tab and returns to the note view
- Refetch: when the graph opens / on external vault changes (`vault:changed`) / after in-app note saves while the graph is shown (~400ms debounce)
- Empty states: "ノートがありません" (no notes) when there are no notes, and "本文に `[[ノート名]]` を書くとつながります" (write `[[note name]]` in a body to connect) when there are notes but no edges
- Scale: up to **a few hundred notes**. All-pairs repulsion is O(n²), so larger vaults get slow
- Non-goals: linking/click navigation of `[[…]]` in preview / live preview / editor, `[[` completion / auto-linking in the editor, ghost nodes for unresolved links, edge weights (number of links), tag/folder edges (including coloring and clustering), local graph / filters / search, minimap / image export, a keymap action for toggling the graph

## UI / Theme

- The layout is macOS-native in style (rounded corners, hairline dividers, system fonts). The window's top tab bar and sidebar top form a continuous drag region aligned with the macOS traffic lights. To avoid a white flash on launch, `backgroundColor` (default dark) is set on `BrowserWindow` only when transparency is off (with transparency on, Electron makes the WebContents background transparent, so it isn't set)
- On Windows/Linux the hidden title bar is replaced by custom React window controls (minimize / maximize / restore / close) at the right edge of the header. They call main-process IPC (`window:*`) and follow maximize/unmaximize events (with full-screen/resize fallback for Linux window managers); the settings window keeps its native frame
- The sidebar can be resized by dragging its right-edge handle (clamped to 200–420px; double-click resets to 256px). Width is session-only React state and not persisted
- The `default-dark` / `default-light` themes in `plugins/theme-defaults/` use macOS system colors (systemBlue, etc.). Other bundled themes (nord / kanagawa ×3 / solarized / one-dark) are unchanged
- Theme tokens are defined as `--app-*` CSS variables and mapped to Tailwind `bg-app-*` / `text-app-*` / `border-app-*` / `ring-app-*` utilities in the `@theme` block of `apps/electron-vite/src/renderer/src/index.css` (removing `@theme` stops these utilities from being generated). New tokens reference existing ones via `var()` in `:root`, so unsupported themes fall back automatically
- Main tokens: `--app-window` / `--app-bg` / `--app-surface` / `--app-sidebar` / `--app-border` / `--app-text-*` / `--app-accent*` / `--app-selection` / `--app-editor-*` / `--app-syntax-*`
- **Transparent background**: the toggle in Settings → Appearance enables vibrancy (`under-window`) on macOS and acrylic (`backgroundMaterial: 'acrylic'`) on Windows (Windows 11 22H2+; unsupported on Linux, where the toggle is disabled). It is saved in `settings.appearance.transparentBackground` and applied at runtime via `setVibrancy` / `setBackgroundMaterial` + `setBackgroundColor`. The renderer only sets `<html data-transparent="true">`; injected `[data-theme][data-transparent='true']` rules make each theme's surface tokens (`--app-window` / `--app-surface` / `--app-editor-bg`, etc.) translucent with `color-mix(in srgb, <original> <alpha>, transparent)`. Text and borders stay opaque; for legibility, chrome is 55% / surfaces 72%, higher for light themes (68% / 80%)
- UI components can be viewed in Storybook (`vp run storybook:desktop` / build with `vp run build-storybook:desktop`)

## Development commands

Run from the repository root. `:desktop` targets `apps/electron-vite`, `:www` targets `apps/www`.

- **Install**: `vp install`
- **Dev (desktop)**: `vp run dev:desktop`
- **Dev (www)**: `vp run dev:www`
- **Build**: `vp run build:desktop` / `vp run build:www`
- **Start**: `vp run start:desktop` / `vp run start:www`
- **Dist**: `vp run dist:desktop` / `vp run dist:www`
- **Storybook**: `vp run storybook:desktop` / `vp run storybook:www`
- **Build Storybook**: `vp run build-storybook:desktop` / `vp run build-storybook:www`
- **Typecheck**: `vp run typecheck:desktop` / `vp run typecheck:www`
- **Test**: `vp run test:desktop` / `vp run test:www`
- **Lint**: `vp run lint`
- **Check**: `vp run check`
- **Format**: `vp run format`
- **Format:Check**: `vp run format:check`

The test scripts run only the vitest `unit` project. The `storybook` project, which needs Playwright browsers, is intentionally excluded (check Storybook manually with `vp run storybook:desktop`).

## Development loop

Repository changes start as a plan under `docs/plans/active/`, then pass through review and quality gates before a PR is opened.

1. `plan` - write the plan and create a clean task worktree
1. `work` - implement the plan in slices
1. `self-review` - review your own diff and fix what you find
1. `verify` - check acceptance criteria and static analysis
1. `test` - run the test suites and record the results
1. `sync-docs` - push behavior changes into the docs
1. `cross-review` - second opinion from another model
1. `pr` - open the pull request

`scripts/check-pipeline-sync.sh` verifies that README, AGENTS.md, the skills and the rules all still describe this loop.

## Architecture

A pnpm workspace monorepo (`pnpm@12.21.0`). The root is a toolchain-only package holding Vite+ (`vite-plus`) lint / fmt / check and workspace-wide scripts. The Electron app lives in `apps/electron-vite` (`@notia/desktop`) and the marketing/download site in `apps/www`. Pure keymap functions used by both main and renderer live in the app's `src/shared/`, referenced via the `#shared/keymap` alias.

- `apps/electron-vite/src/main/db/` — SQLite (schema / read-only index repository)
- `apps/electron-vite/src/main/vault/` — the vault layer (frontmatter parser, `.md` read/write, index rebuild, file watching, vault service, system git `git.ts`, migration/import)
- `apps/electron-vite/src/main/graph/` — wikilink parsing (`wikilink.ts`) and graph building (`graph-data.ts`), used by the read-only `graph:get` IPC
- `apps/electron-vite/src/main/import-export.ts` — index → Markdown export (helper)
- `apps/electron-vite/src/preload/` — `window.api` bridge (IPC surface + types)
- `apps/electron-vite/src/renderer/` — React UI (NoteSidebar / MarkdownEditor / DailyCalendar / TagList / TrashList / SettingsModal / vault picker UI / graph view `components/graph/GraphView/` / git management UI `components/git/`)
- `apps/electron-vite/src/shared/keymap/` — pure keymap functions (`#shared/keymap`)
- `apps/www/` — marketing / download site (React + Vite + Tailwind CSS v4, served on Cloudflare Pages)

Root `<task>:desktop` scripts delegate to `vp -C apps/electron-vite run <task>`, and `<task>:www` to `vp -C apps/www run <task>`. Individual tasks can also be run with `vp -C apps/<app> <command>` (e.g. `vp -C apps/www dev`).

