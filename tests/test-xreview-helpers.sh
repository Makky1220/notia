#!/usr/bin/env bash
# test-xreview-helpers.sh — unit tests for scripts/xreview-helpers.sh
#
# Tests pick_reviewer and count_triage_findings helpers.
# Run: bash tests/test-xreview-helpers.sh
# Exit 0 = all pass, exit 1 = any failure.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
HELPERS="$REPO_ROOT/scripts/xreview-helpers.sh"

PASS=0
FAIL=0

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [ "$expected" = "$actual" ]; then
    printf '  PASS: %s\n' "$label"
    PASS=$((PASS + 1))
  else
    printf '  FAIL: %s — expected "%s", got "%s"\n' "$label" "$expected" "$actual"
    FAIL=$((FAIL + 1))
  fi
}

# Source the helpers (functions only, no side effects)
# shellcheck source=../scripts/xreview-helpers.sh
. "$HELPERS"

printf '=== pick_reviewer tests ===\n'

# claude → codex
assert_eq 'pick_reviewer "claude" → codex' 'codex' "$(pick_reviewer "claude")"

# codex → claude
assert_eq 'pick_reviewer "codex" → claude' 'claude' "$(pick_reviewer "codex")"

# opencode → opencode
assert_eq 'pick_reviewer "opencode" → opencode' 'opencode' "$(pick_reviewer "opencode")"

# Case normalization
assert_eq 'pick_reviewer "Claude" → codex' 'codex' "$(pick_reviewer "Claude")"
assert_eq 'pick_reviewer "CODEX" → claude' 'claude' "$(pick_reviewer "CODEX")"
assert_eq 'pick_reviewer "OpenCode" → opencode' 'opencode' "$(pick_reviewer "OpenCode")"
assert_eq 'pick_reviewer "OPENCODE" → opencode' 'opencode' "$(pick_reviewer "OPENCODE")"

# Fallback for empty/unknown driver
assert_eq 'pick_reviewer "" → codex (default fallback)' 'codex' "$(pick_reviewer "")"
assert_eq 'pick_reviewer "unknown" → codex (fallback)' 'codex' "$(pick_reviewer "unknown")"

# Default behavior (no arg, no env) — should use RALPH_PRIMARY_CLI or "claude"
unset RALPH_PRIMARY_CLI
assert_eq 'pick_reviewer (no arg, no env) → codex' 'codex' "$(pick_reviewer)"

# RALPH_PRIMARY_CLI override
export RALPH_PRIMARY_CLI=opencode
assert_eq 'pick_reviewer (no arg, RALPH_PRIMARY_CLI=opencode) → opencode' 'opencode' "$(pick_reviewer)"
unset RALPH_PRIMARY_CLI

printf '\n=== count_triage_findings tests ===\n'

# Create a temporary triage report for testing
TMPDIR_TEST=$(mktemp -d)
TRIAGE_FILE="$TMPDIR_TEST/triage-report.md"

cat > "$TRIAGE_FILE" <<'EOF'
# Cross-review triage: test-plan

- Cycle: 1/2
- After triage: ACTION_REQUIRED=2, WORTH_CONSIDERING=1, DISMISSED=3

## ACTION_REQUIRED

| Finding | File | Severity | Triage rationale |
|---------|------|----------|-----------------|
| Bug A | src/a.ts:10 | HIGH | Real issue |
| Bug B | src/b.ts:20 | MEDIUM | Real issue |

## WORTH_CONSIDERING

| Finding | File | Severity | Triage rationale |
|---------|------|----------|-----------------|
| Style C | src/c.ts:30 | LOW | Debatable |

## DISMISSED

| Finding | File | Severity | Reason |
|---------|------|----------|--------|
| False D | src/d.ts:40 | LOW | false-positive |
| Safe E | src/e.ts:50 | LOW | context-aware-safe |
| OOF F | src/f.ts:60 | LOW | out-of-scope |
EOF

assert_eq 'count ACTION_REQUIRED from summary' '2' "$(count_triage_findings "$TRIAGE_FILE" ACTION_REQUIRED)"
assert_eq 'count WORTH_CONSIDERING from summary' '1' "$(count_triage_findings "$TRIAGE_FILE" WORTH_CONSIDERING)"
assert_eq 'count DISMISSED from summary' '3' "$(count_triage_findings "$TRIAGE_FILE" DISMISSED)"

# Empty file
EMPTY_FILE="$TMPDIR_TEST/empty.md"
touch "$EMPTY_FILE"
assert_eq 'count from empty file' '0' "$(count_triage_findings "$EMPTY_FILE" ACTION_REQUIRED)"

# Non-existent file
assert_eq 'count from non-existent file' '0' "$(count_triage_findings "$TMPDIR_TEST/nope.md" ACTION_REQUIRED)"

rm -rf "$TMPDIR_TEST"

printf '\n=== detect_base_branch tests ===\n'

# detect_base_branch should return something (we can't test the exact value without knowing repo state)
_result=$(detect_base_branch)
if [ -n "$_result" ]; then
  printf '  PASS: detect_base_branch returns non-empty value: %s\n' "$_result"
  PASS=$((PASS + 1))
else
  printf '  FAIL: detect_base_branch returned empty\n'
  FAIL=$((FAIL + 1))
fi

# RALPH_XREVIEW_BASE override
export RALPH_XREVIEW_BASE=custom-branch
assert_eq 'detect_base_branch with RALPH_XREVIEW_BASE=custom-branch' 'custom-branch' "$(detect_base_branch)"
unset RALPH_XREVIEW_BASE

printf '\n=== Summary: %d passed, %d failed ===\n' "$PASS" "$FAIL"

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
exit 0
