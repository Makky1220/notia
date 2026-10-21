# Test report: graph-view-settings

- Date: 2026-10-22
- Plan: `docs/plans/active/2026-10-21-graph-view-settings.md`
- Tester: opencode (skill: test)
- Scope: Unit tests, Storybook visual/interaction tests, E2E probe

## Unit tests (`pnpm run test`)

| Project | Files | Tests | Result          |
| ------- | ----- | ----- | --------------- |
| unit    | 28    | 392   | ✅ **ALL PASS** |

All 392 unit tests pass, including:

- `graph-layout.test.ts` (36 tests): layout creation, step simulation, parameter injection, settle behavior, parameter effects (linkDistance, gravity), reheat, viewport, hit-test
- `settings-model.test.ts`: `mergeSettings`, `clampGraphSettings`, deep merge for `graph` section
- `repositories.test.ts`: `storeSettings` graph deep merge, partial update preservation
- `keymap.test.ts`, `font-availability.test.ts`, `vault-service.test.ts`, etc.

## Storybook tests (`pnpm vitest run --project storybook`)

| Target                | Files | Tests | Result                |
| --------------------- | ----- | ----- | --------------------- |
| GraphView.stories.tsx | 1     | 6     | ✅ **ALL PASS**       |
| Other stories         | 21    | 121   | 1 FAIL (pre-existing) |

### GraphView stories (new + existing):

- `Default` — basic render with default settings
- `WithEdges` — connected nodes
- `Empty` — no nodes
- `IsolatedNodes` — no edges
- `CustomSettings` — **NEW**: verifies custom linkDistance/gravity applied to layout
- `SettingsChangeKeepsPositions` — **NEW**: verifies settings change preserves positions and animates

### Pre-existing failure (unrelated to this feature):

- `Editor.stories.tsx > Emoji Completion` — flaky test (status 'pending' vs 'active')
- Tracked in tech debt; occurs in CI occasionally; not caused by graph settings changes

## E2E probe (`node --experimental-strip-types docs/evidence/graph-settings-e2e-probe.mts`)

| Scenario                   | Assertion                                          | Result  |
| -------------------------- | -------------------------------------------------- | ------- |
| Default (no graph section) | settings = {0.6, 2}, layout renders                | ✅ PASS |
| linkDistance=1.5 seeded    | mean edge length > 1.3× default (2.5× actual)      | ✅ PASS |
| gravity=8 seeded           | mean centre distance < 0.9× default (0.68× actual) | ✅ PASS |
| Out-of-range DB (99)       | clamped to 2.0                                     | ✅ PASS |
| Partial update {gravity:5} | linkDistance preserved (1.2)                       | ✅ PASS |
| Modal AC1                  | Graph section, readouts 0.60/2.0, reset button     | ✅ PASS |
| Modal AC2                  | Slider → animation (maxPerFrame 20.7px), DB save   | ✅ PASS |
| Modal AC4                  | Restart restores saved settings                    | ✅ PASS |
| Modal AC7                  | Reset to defaults restores 0.6/2.0                 | ✅ PASS |

## Coverage summary

| Area                                            | Coverage | Notes                                                     |
| ----------------------------------------------- | -------- | --------------------------------------------------------- |
| Settings model (`graph` section)                | ✅       | mergeSettings, clampGraphSettings, defaults               |
| Repository deep merge                           | ✅       | graph-only deep merge, partial updates                    |
| Layout engine (`linkDistance`/`gravity` params) | ✅       | LayoutState, createLayoutState, stepLayout                |
| GraphView integration                           | ✅       | settings prop, effect deps, reheat, position preservation |
| SettingsModal "Graph" section                   | ✅       | sliders, readouts, reset button, English copy             |
| App.tsx wiring                                  | ✅       | bootstrap, debounced save, modal ↔ GraphView              |
| Persistence (SQLite)                            | ✅       | seed → read → modify → restart round-trip                 |

## Verdict

**PASS** — All acceptance criteria (AC1–AC8) verified by:

- Unit tests (392 pass)
- Storybook tests (GraphView: 6 pass; 1 pre-existing unrelated failure)
- E2E probe (all 9 scenarios pass)
- Static analysis (clean)

The implementation is ready for sync-docs and PR creation.
