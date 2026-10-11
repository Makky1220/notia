# Verify — vault watcher: fail synchronously when the watch root is missing

- Date: 2026-10-11
- Branch: `fix/vault-watcher-missing-root`
- Command: `./scripts/run-verify.sh` (full language scope)
- Verdict: PASS

## Static analysis

| Check     | Result | Notes                                              |
| --------- | ------ | -------------------------------------------------- |
| Lint      | PASS   | `oxlint .` — 0 errors (pre-existing warnings only) |
| Typecheck | PASS   | `tsc --noEmit` for node + web projects             |
| Format    | PASS   | touched files clean (`oxfmt --check`)              |

## Spec compliance

- **Acceptance criterion:** `startVaultWatcher` must throw synchronously with a
  clear message when the recursive watch cannot start, on every platform.
  - Satisfied by `fs.statSync(rootAbs)` inside the existing `try`; a missing
    root throws `ENOENT` synchronously and is wrapped as
    `failed to start recursive filesystem watcher for <root>: <reason>`.
  - Linux previously set the recursive watch up asynchronously and did not
    throw synchronously, which is exactly the CI failure on `main`.
- **Contract preserved:** the documented `@throws {Error}` in the JSDoc is now
  honoured consistently; no public signature change.

## Documentation drift

- JSDoc already documents the throw contract; no doc update required.
- `docs/` cross-references to `watcher.ts` remain accurate.

## Evidence

- `./scripts/run-verify.sh` output (lint + typecheck + full unit suite) passed
  with 195 tests green.
- Raw evidence log: `docs/evidence/verify-2026-10-11-101345.log` (untracked).

## Remaining unverified

- Behaviour on the Linux CI runner is validated by the new simulated-Linux
  regression test locally; the actual Linux CI run is confirmed only once the
  PR check completes.
