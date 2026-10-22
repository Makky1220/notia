# Cross-review triage: graph-view-settings

- Driver: opencode Reviewer: opencode (model: nemotron-3-ultra-free)
- Cycle: 1/2 (cap: 2)
- After triage: ACTION_REQUIRED=2, WORTH_CONSIDERING=3, DISMISSED=2
- Date: 2026-10-22
- Plan: `docs/plans/active/2026-10-21-graph-view-settings.md`
- Self-review: `docs/reports/self-review-2026-10-21-graph-view-settings.md`
- Verify: `docs/reports/verify-2026-10-21-graph-view-settings.md`

## ACTION_REQUIRED

### 1. `clampNumber` treats booleans/empty strings as numbers instead of falling back to defaults

- **Severity**: MEDIUM (reviewer) → ACTION_REQUIRED (triaged)
- **File**: `src/shared/graph-settings.ts:51`
- **Finding**: `Number(true) === 1`, `Number('') === 0`, `Number(false) === 0`. The comment says "非数値は既定値へフォールバック" but the code coerces then clamps. Corrupted DB JSON with `linkDistance: true` or `linkDistance: ""` becomes min/max instead of default.
- **Triage**: Genuine bug. Self-review flagged as LOW but behavior contradicts documented intent. Must fix to reject non-numbers before coercion.
- **Fix**: Add `if (typeof value === 'boolean' || value === '') return fallback;` before `Number(value)`.

### 2. Stale measured values in `LayoutState` comments

- **Severity**: MEDIUM (reviewer) → ACTION_REQUIRED (triaged)
- **File**: `src/renderer/src/lib/graph-layout.ts:41-43, 52-56`
- **Finding**: Comments claim "300 ステップ後 ≒ 137.7" and "平衡半径は約 3940px" but actual measurements differ (142.2px, different radius). Documentation drift in physics parameters misguides future tuning.
- **Triage**: Real documentation bug. Values were copied from old constants and not re-measured. Should update or remove specific numbers.
- **Fix**: Re-measure with current code and update comments, or replace specific numbers with "measured separately" note.

## WORTH_CONSIDERING

### 3. Asymmetric deep-merge only for `graph` section

- **Severity**: HIGH (reviewer) → WORTH_CONSIDERING (triaged)
- **File**: `src/main/db/repositories.ts:354-366`
- **Finding**: Only `graph` gets deep-merge treatment; future multi-field sections will silently lose siblings on partial updates.
- **Triage**: **Out-of-scope** per spec constraints ("他のセクションの既存挙動は変更しない" — don't change existing behavior for other sections). The asymmetry is an intentional design decision documented in the spec and plan. Future sections can generalize when needed.
- **Dismissal category**: `out-of-scope`

### 4. Settings save effect guard diverges from sibling effects

- **Severity**: HIGH (reviewer) → WORTH_CONSIDERING (triaged)
- **File**: `src/renderer/src/App.tsx:771-778`
- **Finding**: New `graphSettings` save effect checks only `settingsReadyRef.current`; 5 existing effects check `settingsReadyRef.current && !syncedSettingsRef.current`. `syncedSettingsRef` is a dead flag (always `false`).
- **Triage**: **Context-aware-safe** — divergence exists but has zero behavioral impact today because the flag is never set true. Self-review flagged as LOW with note "同期レイヤーが復活した場合にだけ食い違う". If sync layer returns, it will be addressed then. Aligning now adds churn without benefit.
- **Dismissal category**: `context-aware-safe`

### 5. Test helpers embedded in stories file

- **Severity**: LOW (reviewer) → WORTH_CONSIDERING (triaged)
- **File**: `src/renderer/src/components/graph/GraphView/GraphView.stories.tsx:40-73`
- **Finding**: `waitForSettled`, `parseTranslate`, `distance` are 219 lines of test infrastructure inside Storybook file; not reusable by unit tests.
- **Triage**: Valid code organization concern but not blocking. Storybook stories are not importable by Vitest; helper logic can't be reused. Low priority follow-up.
- **Dismissal category**: `style-preference` (organization, not correctness)

### 6. Bootstrap re-save on non-default values

- **Severity**: LOW (reviewer) → WORTH_CONSIDERING (triaged)
- **File**: `src/renderer/src/App.tsx:271-281`
- **Finding**: If user has saved `graph: { linkDistance: 1.2 }`, bootstrap loads it, `setGraphSettings` sees reference change, triggers debounced save — writing same value back (updating `updated_at`).
- **Triage**: Harmless but noisy (unnecessary DB write on every startup for customized users). Self-review notes "影響なし". Low priority follow-up.
- **Dismissal category**: `style-preference` (optimization, not correctness)

### 7. `kick` in effect dependency array without stability guarantee

- **Severity**: MEDIUM (reviewer) → WORTH_CONSIDERING (triaged)
- **File**: `src/renderer/src/components/graph/GraphView/GraphView.tsx:322`
- **Finding**: Effect `[data, seed, linkDistance, gravity, kick]` depends on `kick`; if not stable, spurious `reheatLayout` calls.
- **Triage**: **False positive** — verified stable: `syncButtons` and `draw` have empty deps `[]`; `frame` depends on `[draw, syncButtons]` (stable); `kick` depends on `[frame]` (stable). No instability possible.
- **Dismissal category**: `false-positive`

## DISMISSED

### 8. Security / Correctness — No new risks found

- **Severity**: — (reviewer noted ✅)
- **Triage**: Confirmed. No new npm deps, no dangerous patterns, IPC sanitized, SQL parameterized, settings are local prefs.

### 9. Test Coverage — Strong

- **Severity**: — (reviewer noted ✅)
- **Triage**: Confirmed. All areas covered per spec.

## Summary

| Category          | Count | Items                                                                                                                     |
| ----------------- | ----- | ------------------------------------------------------------------------------------------------------------------------- |
| ACTION_REQUIRED   | 2     | clampNumber non-number handling, stale layout comments                                                                    |
| WORTH_CONSIDERING | 3     | asymmetric deep-merge (out-of-scope), guard divergence (context-aware-safe), test helpers/org + bootstrap re-save (style) |
| DISMISSED         | 2     | false-positive (kick stability), reviewer positives (security/coverage)                                                   |

**Recommendation**: Fix the 2 ACTION_REQUIRED items (trivial one-liners), then proceed to PR. The WORTH_CONSIDERING items are either out-of-scope per spec, context-aware-safe, or style preferences that don't block merge.
