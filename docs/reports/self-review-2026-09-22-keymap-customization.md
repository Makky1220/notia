# Self-review report: keymap customization

- Date: 2026-09-22
- Plan: docs/plans/active/2026-09-22-keymap-customization.md
- Reviewer: opencode (inline fallback — `reviewer` subagent type unavailable in this harness)
- Scope: full branch diff vs base `090fe2cf09fc1eb4ca7b0daa8d59a8918d3cb8a9` (4 implementation slices + plan bookkeeping)

## Evidence reviewed

- `git diff` (25 files, +2240/-57) — all production, test, config, and doc files.
- Full reads of the new core modules: `src/shared/keymap.ts` (parse/normalize/format/match/resolve/comboFromEvent), `src/shared/keymap-catalog.ts`, `src/renderer/src/hooks/useKeymapDispatcher.ts`, `src/renderer/src/lib/markdown-commands.ts`, `src/renderer/src/components/settings/KeymapSettings/KeymapSettings.tsx`, and the App.tsx wiring (keymap state, dispatcher mount, MarkdownEditor props, SettingsModal props).
- Diff-level scan for debug code / secrets / TODO markers (only `console.log` is the persistence probe's intended PASS line).

## Findings

| Severity | Area            | Finding                                                                                                                                | Evidence                     | Recommendation                                                                                                                     |
| -------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| LOW      | maintainability | `KeymapSettings` syncs three refs (`overrides`/`onChange`/`onCaptureChange`) with three dep-less `useEffect`s that run on every render | `KeymapSettings.tsx:61-69`   | Consolidate into one effect or a single `useRef`-assignment pattern; behavior is correct as-is (refs must be fresh during capture) |
| LOW      | readability     | App's `keymapActions` object is rebuilt on every render                                                                                | `App.tsx:500-539`            | Fine — the dispatcher hook keeps it in a ref; could be memoized if profiling ever shows contention, otherwise leave                |
| LOW      | maintainability | Tests rely on catalog row order (`1st row = app.search-notes`, `2nd = app.new-note`, `6th = app.view-editor`)                          | `KeymapSettings.stories.tsx` | Add comment already present; if catalog order ever changes, these selectors break — acceptable for story tests                     |

## Positive notes

- Context guard (modifier-less combo + editable target) is correctly placed AFTER `matchesCombo` strict-parity check, so ordinary typing is never hijacked.
- Capture-phase `stopPropagation`/`preventDefault` gives deterministic precedence over CodeMirror's contentDOM handlers and the markdown keymap's `Mod-b`/`Mod-i` — the layout-independent `e.code` matching also fixes `mod+shift+7/8` on US layouts (deviation recorded in plan).
- `comboFromEvent` cleanly maps physical keys, rejects pure modifiers / Meta-on-Windows, and returns `normalizeCombo` output (single canonical path).
- `mergeKeymap` in main drops unknown ids / non-strings / invalid combos and stores canonical forms; `SETTINGS_VERSION` unchanged (additive merge).
- Flush effect guarded by `lastSaveRequestRef` — avoids re-flushing when `onSave` identity changes per render.
- Duplicate combos are blocked with a user-visible message and recording continues; modifier-less combos get a non-blocking warning; recording a default combo removes the override (minimal settings.json).
- No secrets, no debug leftovers, no `TODO`/`FIXME`, no unsafe deserialization or shell eval (probe uses fixed `/tmp` dirs + isolated XDG/user-data-dir).

## Tech debt identified

| Debt item  | Impact | Why deferred | Trigger to pay down | Related plan/report |
| ---------- | ------ | ------------ | ------------------- | ------------------- |
| (none new) | —      | —            | —                   | —                   |

_(The pre-existing settings-store unit-test gap in `docs/tech-debt/2026-08-25-settings-json-store.md` is partially addressed by the new vitest `unit` project; full settings merge/save unit coverage remains future work — tracked in `/sync-docs`.)_

## Recommendation

- Merge: **Yes** (no blocking findings; 3 low-severity follow-ups)
- Follow-ups:
  1. Optionally consolidate the three ref-sync effects in `KeymapSettings.tsx`.
  2. Consider unit-covering `mergeSettings`/`mergeKeymap` now that a vitest `unit` project exists.
  3. Keep the catalog-order dependence in story selectors commented (already done).
