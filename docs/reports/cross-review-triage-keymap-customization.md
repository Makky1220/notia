# Cross-review triage report: keymap-customization

- Date: 2026-09-22
- Plan: docs/plans/active/2026-09-22-keymap-customization.md
- Base branch: main
- Driver: opencode
- Reviewer: opencode (two runs — stdout review by `muse-spark-1.3-contributor-free`; second report `ADVERSARIAL_REVIEW.md` written by the first run, `nemotron-3.5-lightning-free`, recovered from the worktree after the run was killed)
- Triager: opencode (main context)
- Self-review cross-ref: yes (docs/reports/self-review-2026-09-22-keymap-customization.md)
- Cycle: 1/2
- Total reviewer findings: 14 (7 stdout + 7 file-report)
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=6, DISMISSED=8

## Triage context

- Active plan: docs/plans/active/2026-09-22-keymap-customization.md
- Self-review report: docs/reports/self-review-2026-09-22-keymap-customization.md
- Verify report: docs/reports/verify-2026-09-22-keymap-customization.md
- Implementation context summary: branch feat/keymap-customization (17 catalog actions; dispatch via capture-phase window handler with refs; settings.json overrides only, canonicalized in main `mergeKeymap`; CodeMirror keymap NOT injected per plan deviation). Key facts for triage:
  - `App.tsx:462` always persists the **full** `keymapOverrides` record (`setKeymapOverrides` spreads the whole map on every change and reset), so `updateSettings({ keymap })` replace-semantics cannot drop prior overrides.
  - `useCodeMirror.ts` never calls `view.destroy()` and `wrapSelection`/actions null-guard, so a stale `editorViewRef` after unmount is a detached-but-alive view → silent no-op, not a throw.
  - The `mod+\` (toggle-sidebar) and `mod+,` (open-settings) defaults are from the plan's AC table (VS Code-style conventions), and `mod` → Cmd/Ctrl per platform is the documented convention (`matchesCombo` + `comboFromEvent` tests pin it).

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |

## WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 1 | HIGH (stdout): unguarded action invocation + dangling `EditorView` ref can throw out of the capture handler; `preventDefault` never runs | Real robustness gap but severity overstated: `useCodeMirror` never destroys the view and actions null-guard, so a stale ref after unmount dispatches on a detached-but-alive view → silent no-op. Worth hardening cheaply: clear ref on unmount + wrap the action call and preventDefault in try/finally | src/renderer/src/App.tsx (onEditorViewReady), src/renderer/src/hooks/useKeymapDispatcher.ts, src/renderer/src/components/editor/MarkdownEditor/MarkdownEditor.tsx |
| 2 | MEDIUM (stdout): `mod` vs `ctrl` functional duplicate on Windows/Linux bypasses duplicate guard | Confirmed real but only reachable via hand-edited `settings.json` (the recording UI canonicalizes ctrl→mod on non-mac). Cheap fix: dedupe by functional equivalence in `mergeKeymap`/`resolveKeymap` | src/main/settings.ts, src/shared/keymap.ts, src/renderer/src/components/settings/KeymapSettings/KeymapSettings.tsx |
| 3 | MEDIUM (stdout): capture/disabled race can fire the bound action while recording | Mechanics verified: capture-phase dispatcher runs before the recorder's bubble listener; `disabledRef` updates via effect. Practically near-zero for humans; hardening: synchronous "capturing" flag beside the ref | src/renderer/src/hooks/useKeymapDispatcher.ts, src/renderer/src/components/settings/KeymapSettings/KeymapSettings.tsx |
| 4 | MEDIUM (stdout): `mergeKeymap` persists duplicate combos (hand-edited file), no load-time warning | Overlaps #2. Per-entry sanitize matches its contract; global uniqueness only enforced at capture time. Load-time dedupe + warning is a reasonable follow-up | src/main/settings.ts |
| 5 | LOW (stdout): `resolveKeymap` returns the raw override instead of `normalizeCombo(override)` | Confirmed (validates with `normalizeCombo !== null` but stores the original). Main canonicalizes on save so it self-heals after one launch; a one-line `normalizeCombo(override) ?? DEFAULT` makes renderer behavior independent of file hygiene | src/shared/keymap.ts |
| 6 | LOW (file report): `#shared` alias duplicated in both `electron.vite.config.ts` and `.storybook/main.ts` | Legitimate maintenance note: two toolchains each resolve the app alias today (in sync, verified). Centralizing into one shared module is a low-priority refactor | electron.vite.config.ts, .storybook/main.ts |

## DISMISSED

| #   | Reviewer finding | Dismissal reason | Category |
| --- | ---------------- | ---------------- | -------- |
| 7 | HIGH (stdout): modifier-less single-char bindings hijack page; editor-scope modifier-less combo never fires while editing (contentEditable) | Modifier-less combos are deliberately permitted with a non-blocking warning and the dispatcher narrows them to non-editable targets — an explicit plan decision previously recorded | context-aware-safe |
| 8 | LOW (stdout): Escape / Backspace / Delete can never be bound; no test asserts intentionality | Designed behavior: Escape cancels recording, Backspace/Delete reset the current binding — exercised by `EscapeCancels` / `BackspaceResets` stories | out-of-scope |
| 9 | HIGH (file report): `updateSettings` overwrites the entire keymap object on each call → "critical data-loss bug" | **False positive.** The renderer always sends the complete in-memory `keymapOverrides` (App.tsx:462; every change/reset spreads the full record), so `mergeSettings` replace-semantics cannot lose prior overrides — the persistence probe's Phase 2 (restore) and Phase 3 (reset) pass | false-positive |
| 10 | HIGH (file report): `mergeKeymap` silently discards unknown action IDs | By design and recorded in the plan: unknown/invalid overrides fall back to defaults (probe Phase 1 drops `bogus.action`); forward-compat tradeoff accepted | out-of-scope |
| 11 | MEDIUM (file report): default combos are platform-dependent (`mod` → Cmd/Ctrl) | Intentional, documented convention resolved by platform; `matchesCombo`/`comboFromEvent` unit tests pin both branches | context-aware-safe |
| 12 | MEDIUM (file report): `mod+\` backslash combo usability / layout dependence | Default from the plan's AC table (VS Code-style); matching is layout-independent via `e.code` — that is precisely the point of `physicalKeyCandidates`; the "unintentionally chosen" inference read the self-review note backwards (it concerned the verification script's escaping, not the default choice) | false-positive |
| 13 | LOW (file report): `mod+,` may conflict with system shortcuts | `mod+,` IS the platform-standard Preferences shortcut (VS Code convention, plan AC table); not a conflict, a convention match | false-positive |
| 14 | LOW (file report): catalog order dependence in tests/stories | Already identified and accepted in self-review (LOW maintainability item; stories carry row-order comments); catalog invariants are pinned by tests | already-addressed |

## Notes

- Reviewer availability: the skill's pinned default `opencode/nemotron-3-ultra-free` no longer resolves in this environment; `nemotron-3.5-lightning-free` (agentic) hung with no usable output, `deepseek-v4.1-flash` and `gpt-5.6` variants hit provider quota 402, and only `muse-spark-1.3-contributor-free` completed the stdout review. The killed nemotron run still contributed `ADVERSARIAL_REVIEW.md` (recovered at `docs/evidence/adversarial-review-keymap-customization.md`).
- All 6 WORTH_CONSIDERING items harden edge paths the current UI flow cannot reach (hand-edited files, sub-frame key races, unmount races) or are config-level DRY. None undermine the acceptance criteria; none block merge.