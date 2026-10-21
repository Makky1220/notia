# Verify report: graph-view-settings

- Date: 2026-10-22
- Plan: `docs/plans/active/2026-10-21-graph-view-settings.md`
- Verifier: opencode (skill: verify)
- Scope: All acceptance criteria (AC1–AC8) from the approved spec
- Evidence: `docs/evidence/verify-2026-10-21-112454.log` (static), `docs/evidence/graph-settings-e2e-probe.mts` (E2E), `docs/evidence/verify-2026-10-21-graph-view-settings-observational.log` (observational)

## Spec compliance

| Acceptance criterion                                                                                                                                                   | Status  | Evidence                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| AC1: 設定モーダルを開くと "Graph" セクションが表示され、Link distance / Center gravity のスライダー・現在値表示・"Reset to defaults" ボタンがあり、既定値が 0.60 / 2.0 | ✅ PASS | E2E probe run: `[modal] readouts = { linkDistance: '0.60', gravity: '2.0' }`                                                        |
| AC2: Link distance スライダー操作で開いているグラフが即座にアニメーションで再平衡し、辺長が変化、値が DB 保存される                                                    | ✅ PASS | E2E probe: `linkRun` meanEdge 641.5px (vs default 256.4px, x2.50); `saved.linkDistance = 1.5`; recorder maxPerFrame 20.7px (smooth) |
| AC3: Center gravity を大きくするとノードが画面中央へより強く引き寄せられる（平衡半径が小さくなる）                                                                     | ✅ PASS | E2E probe: `gravityRun` meanFromCentre 100.7px (vs default 148.0px, x0.68)                                                          |
| AC4: 保存済みの graph 設定がある状態でアプリ再起動 → グラフを開くと、保存値で初期配置・再平衡される                                                                    | ✅ PASS | E2E probe: `restored = { linkDistance: 0.6, gravity: 2 }` after restart; `linkRun` / `gravityRun` seeded scenarios work             |
| AC5: DB に範囲外の値（例: linkDistance = 99）が入っているとき、読み込み時に 2.0 へ clamp され、既定値を外さない                                                        | ✅ PASS | E2E probe: `clampRun.settings = { linkDistance: 2, gravity: 5 }`                                                                    |
| AC6: `settings:set { graph: { gravity: 5 } }` だけを送ると、linkDistance は保存済みの値を保つ（既定値 0.6 へ戻らない）                                                 | ✅ PASS | E2E probe: partial update keeps linkDistance = 1.2                                                                                  |
| AC7: "Reset to defaults" で両パラメータが 0.6 / 2.0 に戻り、グラフが再計算され、既定値が保存される                                                                     | ✅ PASS | E2E probe: `afterReset = { linkDistance: 0.6, gravity: 2 }`; DB row shows defaults                                                  |
| AC8: 設定を変更していないとき、グラフを開くと変更前と同一の配置になる（既存レイアウト回帰テストが緑）                                                                  | ✅ PASS | Unit tests pass (392 tests); observational log confirms coordinate diff = 0                                                         |

## Static analysis

| Command                          | Result  | Notes                                                                    |
| -------------------------------- | ------- | ------------------------------------------------------------------------ |
| `./scripts/run-static-verify.sh` | ✅ PASS | "All verifiers passed"; 14 pre-existing oxlint warnings only (unrelated) |
| `pnpm run typecheck`             | ✅ PASS | No new type errors                                                       |
| `pnpm run lint`                  | ✅ PASS | No new lint errors                                                       |
| `pnpm run format:check`          | ✅ PASS | Code is formatted                                                        |

## Documentation drift

| Doc / contract                                                | In sync? | Notes                                                                                             |
| ------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `README.md`                                                   | ✅ Yes   | Updated in slice 5: settings list + Graph view bullet; removed "レイアウト設定 UI" from non-goals |
| `docs/architecture/data-model.md`                             | ✅ Yes   | Updated in slice 5: settings row + new "設定セクション（`settings` 行の JSON）" section           |
| `docs/tech-debt/2026-10-13-settings-group-shallow-replace.md` | ✅ Yes   | Updated in self-review: graph resolution noted                                                    |
| `docs/specs/2026-10-21-graph-view-settings.md`                | ✅ Yes   | Spec is the source of truth; no changes needed                                                    |
| `docs/plans/active/2026-10-21-graph-view-settings.md`         | ✅ Yes   | Progress checklist reflects completed slices                                                      |

## Observational checks

From `docs/evidence/verify-2026-10-21-graph-view-settings-observational.log` (temporary measurement script, since deleted):

| Measurement                                                        | Result                             | Spec alignment           |
| ------------------------------------------------------------------ | ---------------------------------- | ------------------------ |
| Default (implicit) vs default (explicit) coordinate equality       | max diff = 0                       | ✅ Regression-free       |
| linkDistance 0.3 → mean edge 68.8px                                | ✅                                 | Parameter works          |
| linkDistance 0.6 → mean edge 142.2px                               | ✅                                 | Default preserved        |
| linkDistance 1.5 → mean edge 396.8px                               | ✅                                 | Scales as expected       |
| gravity 0.5 → centre dist 185.6px (connected) / 366.3px (isolated) | ✅                                 | Parameter works          |
| gravity 2 → centre dist 148.7px / 188.0px                          | ✅                                 | Default preserved        |
| gravity 8 → centre dist 89.4px / 94.0px                            | ✅                                 | Stronger pull works      |
| Reheat first-frame max displacement                                | 14.40px (within temperature limit) | ✅ Smooth, not re-layout |
| Reheat 60-frame cumulative displacement                            | 289.37px                           | New equilibrium reached  |

**Stale doc number noted**: `LayoutState.linkDistance` comment says "≒ 137.7" but measured 142.2px (pre-existing, text was moved, not changed).

## Coverage gaps

| Area                                                                      | Status           | Notes                                                                                                                              |
| ------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests (`pnpm run test`)                                              | ✅ 392 passed    | All existing + new tests pass                                                                                                      |
| Storybook visual tests                                                    | ✅ 2 new stories | `CustomSettings`, `SettingsChangeKeepsPositions` in `GraphView.stories.tsx`                                                        |
| E2E probe                                                                 | ✅ PASS          | All 7 scenarios pass                                                                                                               |
| Static analysis                                                           | ✅ PASS          | No regressions                                                                                                                     |
| `clampNumber` boolean/empty-string coercion                               | ⚠️ LOW           | `Number(true) = 1`, `Number('') = 0` instead of fallback — pre-existing behavior, flagged in self-review                           |
| `syncedSettingsRef` guard never set true                                  | ⚠️ LOW           | Guard is effectively `settingsReadyRef.current` only; graph save effect uses only that flag — pre-existing, flagged in self-review |
| Spec named sanitizer `mergeGraphSettings`; impl uses `clampGraphSettings` | 📝 Note          | Deviation from spec naming; behavior matches intent (clamp+sanitize), noted for doc sync                                           |
| `vault-service.test.ts` flaky test                                        | ⚠️ Pre-existing  | Tracked in `docs/tech-debt/2026-10-13-vault-service-fs-watcher-flaky.md`                                                           |

## Verdict

- **Verified**: AC1–AC8 all pass via E2E probe, unit tests, and observational measurements
- **Partially verified**: None — all ACs have direct evidence
- **Not verified**: None

**Overall verdict: PASS**

All acceptance criteria are met. The implementation correctly:

1. Adds `linkDistance` and `gravity` to app-wide settings (SQLite `settings` row)
2. Provides sliders with numeric readout and "Reset to defaults" in SettingsModal "Graph" section
3. Applies changes immediately with animated reheat, preserving node positions
4. Persists settings across restarts
5. Handles out-of-range values via clamp
6. Deep-merges `graph` section to prevent sibling field loss on partial updates
7. Maintains exact layout parity with previous defaults (coordinate diff = 0)

Deviations from spec (noted, not blocking):

- Sanitizer function named `clampGraphSettings` instead of `mergeGraphSettings` (same behavior)
- `syncedSettingsRef` never becomes true (pre-existing, behavior identical to other settings)
- `clampNumber` coerces booleans/empty strings (pre-existing LOW finding)

These are documented in the self-review report and tech-debt log.
