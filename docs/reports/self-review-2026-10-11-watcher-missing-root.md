# Self-review — vault watcher: fail synchronously when the watch root is missing

- Date: 2026-10-11
- Branch: `fix/vault-watcher-missing-root`
- Scope: `apps/desktop/src/main/vault/watcher.ts`, `apps/desktop/src/main/vault/watcher.test.ts`

## Verdict

PASS — no CRITICAL findings.

## Checks

- **Naming / readability:** `fs.statSync(rootAbs)` sits inside the existing
  `try`/`catch` and is explained by a comment; no new names introduced.
- **Unnecessary changes:** diff limited to the two files that must change; no
  unrelated cleanup, formatting, or renames.
- **Null safety / error handling:** the existing `catch` already normalises
  non-`Error` throwables and the message still names the resolved root; the
  added `statSync` throws synchronously so the delayed Linux error event is no
  longer relied on.
- **Debug code / secrets:** none.
- **Test quality:** the existing regression test now also asserts the error
  message contains the offending root; a second test simulates the Linux
  asynchronous-watch behaviour and fails without the source fix.
- **Commit hygiene:** conventional commits; reports committed separately.

## Notes

- Behaviour change is intentionally limited to _when_ a missing root is
  reported (synchronously instead of via a later `error` event on Linux). A
  valid directory root behaves exactly as before.
