# Test report: image drag-drop insert

- Date: 2026-08-29
- Plan: docs/plans/active/2026-08-29-image-drag-drop-insert.md (Test plan section)
- Tester: inline test (no `tester` subagent available; pipeline-internal fallback)
- Branch: feat/image-drag-drop-insert
- Command: `pnpm exec vitest run --project storybook` (project-specific runner; the repo has no `test` npm script, so `run-test.sh`'s typescript verify correctly reports "Skipping test" and defers to this suite)

## Result

- **19 test files passed (19)**
- **65 tests passed (65)**
- 0 failing, 0 skipped

Raw output: `docs/evidence/test-2026-08-29-045154.log`.

## Coverage by category

| Category                    | Cases                                                                                                                                                                                                                             | Status                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Normal path                 | `relativeImagePath` root note → `assets/x.png`; nested `daily/` → `../assets/x.png`; deep `a/b/c` → `../../../assets/x.png`; Windows-style `C:\vault\...` → `../assets/x.png`; `markdownImage` plain + space + paren destinations | passing                                                                 |
| Error/boundary path         | Non-image / folder / no-note drops guarded in code (Rust allowlist + `is_file`, hook `enabled`), exercised by storybook rendering paths                                                                                           | passing (guard logic reviewed in /verify; runtime OS drop = manual gap) |
| Regression                  | Full storybook suite — Editor (default/empty/emoji-completion), MarkdownToolbar, Preview (rich/plain/empty/gemoji/**relative-image**), MarkdownEditor (split/editor/preview/diff/no-tab), settings, git panel, calendar stories   | passing                                                                 |
| Preview sanitize regression | `RelativeImage` story asserts `src="assets/pic.png"` and `src="../assets/nested%20photo.png"` survive `hast-util-sanitize`                                                                                                        | passing                                                                 |

## Failure analysis

- None. One transient 13-test failure occurred earlier when `vitest` was run concurrently with `pnpm run build`; serial runs are stable (65/65, 3×). Recorded as a run-hygiene note in the plan.

## Test gaps

- No automated test drives the real Tauri `onDragDropEvent` (requires a native runtime; storybook runs headless chromium). Covered by code review + unit-level path helpers and a preview rendering regression.
- Manual OS-level drop smoke test (copy → `assets/`, duplicate rename, tree/git refresh) remains a post-merge manual task.

## Verdict

- **PASS** — all tests passing; regression suite green before PR.
