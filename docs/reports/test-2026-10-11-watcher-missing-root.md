# Test — vault watcher: fail synchronously when the watch root is missing

- Date: 2026-10-11
- Branch: `fix/vault-watcher-missing-root`
- Command: `pnpm --filter @note-app/desktop test` (via `./scripts/run-verify.sh`)
- Verdict: PASS

## Results

- Test files: 15 passed (15)
- Tests: 195 passed (195)
- `src/main/vault/watcher.test.ts`: 9 passed (was 8)

## Coverage of the change

Unit / regression tests in `apps/desktop/src/main/vault/watcher.test.ts`:

1. `rethrows a clear error when the recursive watch cannot start` — missing
   root throws a message matching `/recursive filesystem watcher/` **and**
   naming the offending root.
2. `fails synchronously for a missing root even when the platform watcher
   starts asynchronously` — stubs `fs.watch` to return a watcher (the Linux
   behaviour) and asserts the call still throws synchronously. **This test
   fails without the source fix**, so it reproduces the CI failure on any
   platform.

Edge cases covered:

- missing root on a platform whose `fs.watch` throws synchronously (macOS CI
  local) via test 1;
- missing root on a platform whose `fs.watch` does not throw synchronously
  (Linux CI) via test 2.

## Evidence

- Full suite: 195/195 passing.
- Revert check: with `fs.statSync(rootAbs)` removed, test 2 fails
  (`expected [Function] to throw an error`), confirming it guards the fix.
