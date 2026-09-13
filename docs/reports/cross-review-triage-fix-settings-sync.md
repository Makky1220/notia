# Cross-review triage report: fix-settings-sync

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-fix-settings-sync.md
- Base branch: main
- Driver: opencode
- Reviewer: opencode (separate `opencode run` subprocess, model `opencode/nemotron-3-ultra-free`)
- Triager: opencode (main context)
- Self-review cross-ref: yes
- Cycle: 1/2
- Total reviewer findings: 7
- After triage: ACTION_REQUIRED=1, WORTH_CONSIDERING=3, DISMISSED=3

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