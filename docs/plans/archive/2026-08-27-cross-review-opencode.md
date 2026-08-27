# Cross-review opencode-opencode support

- Status: Draft
- Owner: Claude Code
- Date: 2026-08-27
- Related request: Make cross-review work with two opencode instances (driver + reviewer both opencode)
- Related issue: N/A
- Type: feat
- Branch: feat/cross-review-opencode

## Objective

Allow the `/cross-review` skill to run when `RALPH_PRIMARY_CLI=opencode` — using a separate `opencode run` subprocess as the reviewer with a different model. The existing claude↔codex cross-pair must continue to work unchanged.

## Scope

- Modify `scripts/xreview-helpers.sh` `pick_reviewer()` to handle `opencode` driver
- Add opencode-as-reviewer invocation path to both cross-review skill bodies (`.claude/skills/` and `.agents/skills/`)
- Add `opencode` to Step 2 auto-detect logic in both skill bodies
- Relax the "Do NOT call the same CLI" anti-pattern with an opencode-opencode exception
- Add opencode reviewer availability check (Step 3)
- Update CLI execution modes table in both skill bodies
- Update `tests/test-xreview-helpers.sh` for new pick_reviewer cases
- Apply stashed `ralph.toml` changes (driver_pool, model_pool) to the branch

## Non-goals

- Changing opencode CLI flags or run behavior
- Modifying the org runtime or seat spawning
- Adding new CLI drivers beyond opencode
- Changing triage or reporting logic

## Assumptions

- `opencode run` works headlessly with `--model <provider/model> --auto --format json`
- Different model provider (nemotron) provides genuinely different review perspective
- `opencode` binary is on PATH when driver is opencode
- The existing `--format json` output from opencode run contains structured review findings

## Affected areas

- `scripts/xreview-helpers.sh` — `pick_reviewer()` function
- `.claude/skills/cross-review/SKILL.md` — Step 2, 3, 4, anti-patterns, CLI table
- `.agents/skills/cross-review/SKILL.md` — same changes (synced copy)
- `tests/test-xreview-helpers.sh` — create file with test cases for all pick_reviewer scenarios (including opencode)
- `ralph.toml` — apply stashed driver_pool/model_pool changes

## Design decisions

### Critical fork: Same-CLI exception approach

**Decision**: Add explicit exception to the anti-pattern rule rather than removing it entirely.

**Chosen option**: "Allow opencode-opencode" — add a specific exception clause:

> Exception: opencode-opencode cross-review is allowed because the reviewer runs as a separate `opencode run` subprocess with a different model (nemotron), providing genuine cross-model perspective.

**Rationale**: The rule exists to prevent circular self-validation. With different models (big-pickle driver → nemotron reviewer), the cross-model value is preserved. Removing the rule entirely would weaken guidance for claude↔codex cases.

## Acceptance criteria

- [ ] `pick_reviewer "opencode"` returns `"opencode"`
- [ ] `pick_reviewer "claude"` still returns `"codex"` (no regression)
- [ ] `pick_reviewer "codex"` still returns `"claude"` (no regression)
- [ ] Step 2 auto-detect recognizes `opencode` when both `opencode` and `claude` are on PATH
- [ ] Step 3 checks `opencode` availability via `command -v opencode`
- [ ] Step 4 invokes `opencode run --model "$RALPH_OPENCODE_REVIEWER_MODEL" --auto --format json` with adversarial review prompt
- [ ] Anti-patterns section includes opencode-opencode exception
- [ ] Both `.claude/` and `.agents/` skill bodies are in sync
- [ ] Existing tests pass; new opencode test cases pass
- [ ] `ralph.toml` changes (driver_pool, model_pool) applied to branch

## Implementation outline

1. Apply stashed `ralph.toml` changes to the branch (unstash)
2. Update `scripts/xreview-helpers.sh`:
   - Add `opencode) printf 'opencode\n' ;;` case to `pick_reviewer()`
3. Update both cross-review skill bodies (`.claude/skills/cross-review/SKILL.md` and `.agents/skills/cross-review/SKILL.md`):
   - Step 2a: add opencode to auto-detect (if `which opencode` succeeds, consider it as driver)
   - Step 3: add opencode availability check — `command -v opencode`
   - Step 4: add opencode reviewer invocation — `opencode run --model "${RALPH_OPENCODE_REVIEWER_MODEL:-opencode/nemotron-3-ultra-free}" --auto --format json` with adversarial review prompt
   - Anti-patterns: add exception clause for opencode-opencode
   - CLI execution modes table: add opencode row
   - Description header: update to mention opencode-opencode
4. Create `tests/test-xreview-helpers.sh`:
   - Test `pick_reviewer "claude"` → `"codex"`
   - Test `pick_reviewer "codex"` → `"claude"`
   - Test `pick_reviewer "opencode"` → `"opencode"`
   - Test `pick_reviewer "OpenCode"` → `"opencode"` (case normalization)
   - Test `pick_reviewer ""` → default behavior
5. Run `pnpm run format:check && pnpm run lint` in worktree
6. Create commit

## Verify plan

- Static analysis checks:
  - `pnpm run format:check` passes
  - `pnpm run lint` passes
- Spec compliance criteria to confirm:
  - Both skill bodies are identical (run `diff` between `.claude/skills/cross-review/SKILL.md` and `.agents/skills/cross-review/SKILL.md`)
  - `pick_reviewer` handles all three driver values correctly
- Documentation drift to check:
  - `scripts/check-skill-sync.sh` if available
- Evidence to capture:
  - `git diff` of all changes
  - Test output

## Test plan

- Unit tests:
  - Create `tests/test-xreview-helpers.sh` covering all pick_reviewer scenarios
- Integration tests:
  - Manual: `RALPH_PRIMARY_CLI=opencode bash scripts/xreview-helpers.sh` sources cleanly
  - Manual: `opencode run --model opencode/nemotron-3-ultra-free --auto --format json "Review this test"` succeeds
- Regression tests:
  - All test-xreview-helpers.sh cases pass
- Edge cases:
  - `pick_reviewer ""` (empty driver) — should fallback to default behavior
  - `pick_reviewer "unknown"` — should return default (codex)
- Evidence to capture:
  - Full test output from `tests/test-xreview-helpers.sh`

## Risks and mitigations

| Risk                                                                        | Likelihood | Impact | Mitigation                                                                       |
| --------------------------------------------------------------------------- | ---------- | ------ | -------------------------------------------------------------------------------- |
| `opencode run --format json` output format not structured enough for triage | Medium     | Low    | Step 5 already handles non-structured output (falls back to legacy presentation) |
| opencode run fails or hangs                                                 | Low        | Low    | Step 3 catches unavailability; timeout on bash invocation                        |
| Diff between `.claude/` and `.agents/` skill bodies drifts                  | Medium     | Low    | Explicit sync step; check-skill-sync.sh in CI                                    |

## Rollout or rollback notes

- Feature is opt-in: only activates when `RALPH_PRIMARY_CLI=opencode`
- Rollback: revert the commit; all changes are additive
- No database or state file changes

## Open questions

- None

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (feat/cross-review-opencode)
- [x] Implementation started
- [x] Review artifact created
- [x] Verification artifact created
- [x] Test artifact created
- [ ] PR created
