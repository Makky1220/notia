# Cross-review triage report: fix-settings-sync

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-fix-settings-sync.md
- Base branch: main
- Driver: opencode
- Reviewer: opencode (separate `opencode run` subprocess, model `opencode/nemotron-3-ultra-free`)
- Triager: opencode (main context)
- Self-review cross-ref: yes
- Cycle: 3/3
- Total reviewer findings: 7 (cycle 1) + 5 (cycle 2) + 7 (cycle 3)
- After triage (cycle 1): ACTION_REQUIRED=1, WORTH_CONSIDERING=3, DISMISSED=3
- After triage (cycle 2): ACTION_REQUIRED=1, WORTH_CONSIDERING=2, DISMISSED=2
- After triage (cycle 3): ACTION_REQUIRED=0, WORTH_CONSIDERING=3, DISMISSED=4

## Triage context

- Active plan: docs/plans/active/2026-09-13-fix-settings-sync.md
- Self-review report: docs/reports/self-review-2026-09-13-fix-settings-sync.md
- Verify report: docs/reports/verify-2026-09-13-fix-settings-sync.md
- Implementation context summary: the change serializes settings writes, guards
  sync on complete credentials, auto-recovers InvalidLocalState with a local
  backup + re-open, and exposes a value-shaped `SyncStatus`. Plan explicitly
  chose: `update-settings` never rejects, best-effort startup, self-healing
  recovery (availability over preservation). codex CLI was also attempted as
  the reviewer but is unauthenticated (OpenAI 401), so the skill's
  opencode-opencode subprocess fallback ran instead.

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 1   | HIGH — final `initWithConfig(baseConfig())` fallback in `initDb` sits outside any try/catch. If the local-only open also fails, `initDb` throws, `syncStatus.mode = 'local'` is never set, and module-level `client`/`db` stay null — reproducing the exact null-client failure class this plan exists to eliminate. | Real and worth fixing now, and directly serves acceptance criterion "createClient never leaves the app with a null client." Fix is small: wrap the fallback, record precise status, rethrow so the upstream guard (which catches) still applies. | `src/main/db/client.ts` (initDb) |

## WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 2   | HIGH — `update-settings` swallows `initDb` errors entirely; renderer sees success while backend may be broken. | With fix #1 applied, `initDb` only throws on fatal FS conditions (primary + fallback both fail). The swallow is deliberate per plan; returning a `{ settings, syncWarning }` shape would expand the contract. Cheap part (log + status accuracy) is worth it; shape change is not. | `src/main/index.ts` |
| 3   | MEDIUM — `resetLocalReplica` deletes artifacts without verifying the backup copy succeeded (`.catch(() => undefined)`). | Genuine data-preservation concern, but the deleted db was already unopenable/corrupt (that is why recovery runs), so recoverable-value loss is minimal. Cheap improvement: verify backup before removal. Worth doing alongside #1. | `src/main/db/client.ts` (resetLocalReplica) |
| 5   | MEDIUM — bootstrap `catch {}` is broad and could mask genuine failures (corrupt config dir, migrations, tree). | Real but matches the plan's explicit "best-effort startup" decision and is strictly better than the previous unhandled-rejection behavior. A non-blocking UI banner is a scope expansion; defer. | `src/renderer/src/App.tsx` |

## DISMISSED

| #   | Reviewer finding | Dismissal reason | Category |
| --- | ---------------- | ---------------- | -------- |
| 4   | MEDIUM — `serializeWrite` queue "masks rejections" so callers receive resolved promises on failure. | Factually incorrect: `run = writeQueue.then(task, task)` propagates the task's rejection to the caller; only the internal chain is quenched so later writes still run. The never-reject surface is deliberate (plan) and the renderer guards via `.catch(() => {})`. | false-positive |
| 6   | LOW — `isInvalidLocalStateError` string-matching fragility. | Already recorded as tech-debt by self-review (docs/tech-debt/2026-09-13-libsql-replica-recovery.md) with an upgrade-trigger i-probe. | already-addressed |
| 7   | LOW — `.bak` accumulation over repeated corruption. | POSIX `rename` overwrites the existing `.bak`, so no `.bak.bak` chain occurs on macOS/Linux; only a stale single backup remains. Negligible. | false-positive |

## Verification of counts

- ACTION_REQUIRED: 1
- WORTH_CONSIDERING: 3
- DISMISSED: 3

## Cycle 2 (2026-09-13, after fix `5be6c87`)

Reviewer ran again on the full diff. Counts: 2 HIGH, 2 MEDIUM, 1 LOW.

### Cycle-2 ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 1   | HIGH — `resetLocalReplica` deletes artifacts even when the backup copy failed (non-ENOENT); only logs, does not abort. | Genuine data-integrity risk: e.g. disk-full mid-copy deletes the source with no backup. Fix is small: track backup success, `return false` on non-ENOENT failure so the caller aborts recovery and preserves the original for manual handling. | `src/main/db/client.ts` (resetLocalReplica) |

### Cycle-2 WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 4   | MEDIUM — bootstrap `catch {}` masks genuine startup failures (same as cycle-1 #5). | Still real but still matches the plan's best-effort decision; a UI banner is scope expansion. Deferred. | `src/renderer/src/App.tsx` |
| 5   | LOW — `.gitallowed` pattern `config.*authToken.*settings.*tursoAuthToken.*trim.*;` broader than needed. | Valid narrowing suggestion; a hardcoded-secret line containing the same token sequence could theoretically pass. Cheap to narrow on next touch. | `.gitallowed` |

### Cycle-2 DISMISSED

| #   | Reviewer finding | Dismissal reason | Category |
| --- | ---------------- | ---------------- | -------- |
| 2   | HIGH — `initDb` double-failure leaves `client`/`db` null with no recovery. | This was cycle-1 finding #1, already fixed in `5be6c87`: the fallback records precise status and rethrows; `index.ts` logs. A null client after *both* the sync open and the local-only open fail is physically unavoidable (there is nothing to open); the acceptance criterion covers the preventable silent path, which is now guarded. | already-addressed |
| 3   | MEDIUM — `isInvalidLocalStateError` fragile string matching (re-raised cycle-1 #6). | Already tracked in docs/tech-debt/2026-09-13-libsql-replica-recovery.md with an upgrade-trigger probe. | already-addressed |

### Cycle-2 verification of counts

- ACTION_REQUIRED: 1
- WORTH_CONSIDERING: 2
- DISMISSED: 2

Cycle-1 findings #1 (initDb fallback) now addressed; #4/#5 have no cycle-2 delta.

## Cycle 3 (2026-09-13, after fix `51999c8`; cap raised to 3)

Reviewer ran again. Counts: 2 HIGH, 2 MEDIUM, 3 LOW.

### Cycle-3 ACTION_REQUIRED

None.

### Cycle-3 WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 2   | HIGH — `syncStatus` mutated by `initDb` and `syncNow` without a mutex; interleaved awaits (e.g. `resetLocalReplica` during an `initDb` error path) could let a stale status clobber a fresher one. | Real but rare (only during the `initDb` error path with awaits in between) and low-impact (transient status inaccuracy; `getSyncStatus` always returns a copy). Cheap improvement if touched; acceptable without. | `src/main/db/client.ts` |
| 4   | MEDIUM — bootstrap `catch {}` masks genuine startup failures (re-raised, cycle-1 #5 / cycle-2 #4). | Consistent intent; plan chose best-effort startup; UI banner remains a scope expansion. Deferred. | `src/renderer/src/App.tsx` |
| 5   | LOW — `.gitallowed` pattern broader than necessary. | Reviewer's proposed narrow pattern would not self-match when `.gitallowed` itself is scanned and would not match the scanned blob (content-only lines). Residual risk negligible (requires the token sequence on one line). | `.gitallowed` |

### Cycle-3 DISMISSED

| #   | Reviewer finding | Dismissal reason | Category |
| --- | ---------------- | ---------------- | -------- |
| 1   | HIGH — "`update-settings` IPC handler never persists settings" (rendered as functional regression). | Factually incorrect: `src/main/index.ts:34` calls `await updateSettings(partial)`, which serializes load → merge → `persistSettings` in `settings.ts`. The handler delegates exactly as the reviewer's own fix recommends. | false-positive |
| 3   | MEDIUM — `update-settings` swallows `initDb` errors severally (re-raised cycle-1 #2). | Already mitigated in `5be6c87` (status recorded + logged); fully surfacing requires the `{ settings, syncWarning }` contract change, which is a scope expansion the plan rejected. | out-of-scope |
| 6   | LOW — `isInvalidLocalStateError` fragile string matching (re-raised). | Tracked in docs/tech-debt/2026-09-13-libsql-replica-recovery.md. | already-addressed |
| 7   | LOW — `resetLocalReplica` hardcoded artifact names (re-raised). | Tracked in the same tech-debt doc. | already-addressed |

### Cycle-3 verification of counts

- ACTION_REQUIRED: 0
- WORTH_CONSIDERING: 3
- DISMISSED: 4