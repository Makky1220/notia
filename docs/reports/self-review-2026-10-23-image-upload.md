# Self-review report: Image upload feature

- Date: 2026-10-23
- Plan: docs/plans/active/2026-10-23-image-upload.md
- Reviewer: opencode (inline fallback)
- Scope: Diff from c3148bf (main tip) to HEAD (384ad9c)

## Evidence reviewed

- `git diff c3148bf..HEAD --stat`: 29 files changed, 2460 insertions, 40 deletions
- Full diff inspection of all changed files
- `pnpm run typecheck` — PASS
- `pnpm run lint` — PASS (pre-existing warnings only)
- `pnpm run test` — PASS (469 unit tests)
- `pnpm run format:check` — PASS (430 files)
- Storybook tests — PASS (21 tests across 4 story files)

## Findings

| Severity | Area               | Finding                                                                                    | Evidence                                                         | Recommendation                                                                             |
| -------- | ------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Low      | naming             | `encodePathSegment` helper could be shared if other code needs Markdown-safe path encoding | New helper in `image-insert.ts`, only used by `markdownForImage` | Keep local for now; extract if reused                                                      |
| Low      | readability        | `publishAsset` retry loop adds ~20 lines; concurrent same-name attach is an edge case      | `assets.ts` lines ~170-195                                       | Acceptable; the retry avoids a race that manifests in multi-file drops                     |
| Low      | exception-handling | `pickImage` slash command catches and ignores all errors silently                          | `markdown-commands-registry.ts` lines 35-50                      | Intentional per plan (per-file errors reported by caller), but could log to console in dev |

## Positive notes

- Clean separation of concerns: shared types, main-process storage, renderer insertion, preview rendering, viewer component
- Comprehensive unit tests for all new modules (shared, assets, image-insert, asset-url)
- Storybook coverage for Preview (local/external images, lightbox), ImageViewer (open/close/focus), MarkdownToolbar (picker), MarkdownEditor (drop)
- Security: `readAsset` validates extension, resolves realpath, rejects traversal/absolute/symlink escapes
- No debug code, secrets, or accidental modifications outside scope
- Conventional Commits followed for all 4 commits

## Tech debt identified

| Debt item                                 | Impact                      | Why deferred                                                                        | Trigger to pay down                          | Related plan/report                    |
| ----------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------- |
| `publishAsset` retry loop complexity      | Minor maintenance cost      | Race is rare; loop is bounded (100 attempts)                                        | If flaky concurrent tests appear             | self-review-2026-10-23-image-upload.md |
| Silent error in `pickImage` slash command | Errors invisible in console | Caller (`handlePickImages`) reports per-file errors; slash command has no status UI | If slash command needs its own error surface | self-review-2026-10-23-image-upload.md |

## Recommendation

- Merge: **Yes** (no blocking issues)
- Follow-ups: None required for this PR; tech debt items are low risk and documented
