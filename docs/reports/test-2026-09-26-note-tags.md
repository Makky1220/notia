# Test report: note tags

- Date: 2026-09-26
- Plan: `docs/plans/active/2026-09-26-note-tags.md`
- Branch / HEAD: `feat/note-tags` @ `9cc8274` (updated after cross-review fixes)
- Runner: `./scripts/run-test.sh` (delegates to `run-verify.sh` with `HARNESS_VERIFY_MODE=test`)
- Raw output: `docs/evidence/verify-2026-09-26-012101.log`; per-test listing re-run with
  `--reporter=verbose` for this report

## Verdict

**PASS — 10 files / 121 tests, 0 failed, 0 skipped.** Gate satisfied; safe to proceed to `/pr`.

| Metric          | Baseline (`main` @ `9a6c768`) | After   | Delta |
| --------------- | ----------------------------- | ------- | ----- |
| Total tests     | 90                            | **119** | +29   |
| Unit project    | —                             | 99      | —     |
| Backend project | —                             | 20      | —     |
| Test files      | 8                             | 10      | +2    |

## Coverage by file

| File                                             | Tests | Tag-related                               | New vs base `9a6c768` |
| ------------------------------------------------ | ----- | ----------------------------------------- | --------------------- |
| `src/main/db/repositories.test.ts`               | 25    | 15                                        | +15                   |
| `src/main/sync/sync-store.test.ts`               | 18    | 4 (+1 unknown-entity)                     | +5                    |
| `backend/src/sync.db.test.ts`                    | 13    | 5 (+1 unknown-entity, +1 required-fields) | +7                    |
| `src/main/db/schema.test.ts`                     | 2     | 1                                         | +2 (file is new)      |
| `src/shared/keymap.test.ts`                      | 32    | 0 (regression)                            | 0                     |
| `src/renderer/src/lib/markdown-commands.test.ts` | 12    | 0 (regression)                            | 0                     |
| `src/shared/keymap-catalog.test.ts`              | 5     | 0 (regression)                            | 0                     |
| `src/main/import-export.test.ts`                 | 5     | 0 (regression)                            | 0                     |
| `backend/src/sync.test.ts`                       | 5     | 0 (regression)                            | 0                     |
| `backend/src/auth.test.ts`                       | 2     | 0 (regression)                            | 0                     |

Per-file deltas were counted deterministically (`git show 9a6c768:<file> | grep -c "it("`) and sum to
exactly +31, matching the 90 → 121 total.

## Normal path

- Tag lifecycle: `creates, lists, renames and soft-deletes a tag`; `recreates a tag whose name was released by deletion`
- Assignment: `assigns multiple tags to a note and reads them back`; `re-assigning a removed tag revives the existing link`
- Filtering: `filters notes by tag with OR semantics`; `excludes soft-deleted notes from tag filtering`
- Ordering / naming: `sorts tags by name case-insensitively`; `supports non-latin, emoji and long tag names`
- Migration: `creates tags and note_tags when upgrading a v2 database`
- Sync round trip: `tag / note_tag を受け付けて pull で返せる`; `snapshots tag and note_tag rows in snake_case`; `applies remote tag rows including tombstones`

## Error path

- `rejects an empty tag name` (create and rename)
- `ignores unknown and deleted tag ids in assignment`
- `refuses to rename a tag onto another live tag name` (added during self-review)
- `未知 entity は silent drop せず明示的に拒否する` (HTTP 400)
- `必須フィールドを欠く行はスキップされる`
- `note_tag の複合 id が他ユーザーの行と衝突しても分離される` (cross-user id collision)

## Regression

- `unknown entity handling > rejects an unknown entity instead of writing it to settings` — the pre-existing
  silent-drop hazard the plan targeted (an unregistered entity used to land in the `settings` row)
- `outbox (schema v3) > enqueues folders (including cascade delete targets) and settings` — schema bump did not
  break existing outbox behavior
- `rowSnapshot > returns the local settings row as id="local"` and `applies remote settings to the local row` —
  the explicit-`if` fix in `applyRemoteRow` preserved settings behavior
- All 90 pre-existing tests still green, verified by exact per-file accounting against base `9a6c768`:
  `repositories` 10, `sync-store` 13, `schema` 0, `sync.db` 6, `keymap` 32, `keymap-catalog` 5,
  `markdown-commands` 12, `import-export` 5, `backend/sync` 5, `backend/auth` 2 = 90
- `schema.test.ts > is a no-op on a database already at the current version` — re-running `migrate()` is safe

### Added after cross-review (cycle 2)

- `isSyncEntity recognises known entities and rejects future ones` — all 5 known entities accepted;
  `'workspace'`, `null` and `42` rejected. Guards the forward-compatibility fix in `applyChanges`.
- `lists the notes linked to a tag so tag renames can refresh their chips` — `listNoteIdsByTag` returns
  exactly the linked notes, excludes other tags' notes, and returns `[]` for an unknown tag.

## Storybook project (not part of `pnpm run test`)

`pnpm vitest run --project storybook` → **83 passed / 3 failed (86)**. The 3 failures are
`Header.stories.tsx > With Tabs / Empty Tabs / Sidebar Closed`, confirmed **pre-existing on the base commit**
by stashing all feature work and re-running. All 27 stories in the files touched by this feature pass,
including the new `TagList` stories and the `NoteSidebar` tags-tab stories that assert the
"2 tagged notes" filter bar. `pnpm run test` deliberately excludes this project, so CI is unaffected.

## Gaps

- **No renderer unit tests.** Tag CRUD, filter toggling and chip editing are covered only by Storybook
  `play()` stories and code review; there is no test for `App.tsx`'s tag state wiring, the
  `onSyncTagsChanged` subscription, or the stale-response guard.
- **No connected `play()` flow** covering tag CRUD → filter → chip assignment end to end (needs a stateful
  `App` wrapper and `window.api` mocks). Recorded in the plan Deviations and in tech debt.
- **No real Turso / 2-account E2E.** `sync.db.test.ts` runs against in-memory `libsql`, so the protocol is
  proven but not the deployed service. Plan Non-goal; the client sync engine's tag path has no end-to-end
  observation.
- **No test for the same-name-tag collision arriving via sync** (only the local create/rename guards are
  tested). Tracked as tech debt pending a naming-collision policy.
- **No test that a rejected push retains the outbox.** Read and confirmed by inspection
  (`sync-engine.ts` throws on a non-OK response before `clearOutbox`) but not asserted by a test.
- **No test that `applyChanges` skips an unknown entity end to end.** The guard itself is unit-tested
  (`isSyncEntity`) and `applyChanges` is a private method, so the skip path itself is not exercised
  through the engine. A test would need to inject a malformed `PullResponse`.
