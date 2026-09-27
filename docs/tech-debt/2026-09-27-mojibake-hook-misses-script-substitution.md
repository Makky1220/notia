# Mojibake hook only detects U+FFFD, not script substitution

- Date: 2026-09-27
- Source: `refactor/drizzle-orm-backend-migration` (`/pr` hand-off while auditing PR #15)
- Owner: `/audit-harness`
- Status: not fixed in that PR (harness scope, unrelated to the ORM migration)

## Problem

`.claude/hooks/check_mojibake.sh` is a PostToolUse guard that only looks for
**U+FFFD** (the replacement character). It works correctly for that one case. It
cannot detect the corruption classes that actually recur when an agent writes
Japanese prose, because those produce perfectly valid characters in the wrong
script or the wrong word.

## Evidence

The hook behaves exactly as designed for its narrow case, and misses everything
else. Both probes used a real `PostToolUse` payload on stdin (the hook reads
`.tool_input.file_path` from stdin, so a bare filename argument is a silent
no-op — worth knowing when testing it by hand):

| Probe file content                             | Expected | Actual     | Verdict           |
| ---------------------------------------------- | -------- | ---------- | ----------------- |
| `replacement \uFFFD char`                      | exit 2   | **exit 2** | detected, correct |
| `test \uACB4\uBD80 \uC9C5\uB3C4 line` (Hangul) | exit 2   | **exit 0** | **missed**        |

`jq` is present, so the hook is not silently disabled by the fail-open path.

## Missed corruption classes, with real instances

All of the following reached a committed file during the drizzle-orm migration
work and had to be found by hand. Each is invisible to the hook:

1. **Hangul substitution.** `... \u53D7\u3051 \uB0B4\uBD80 \uC7AC\uC2DC\uB3C4\u3057\u3066 ...`
   (Korean words in a Japanese sentence). Found in
   `docs/reports/cross-review-triage-drizzle-orm-backend-migration.md`.
2. **Simplified-Chinese substitution.** `\u516C\u5F0F\u8BB0\u8F7D` (simplified) where
   `\u516C\u5F0F\u8A18\u8F09` was intended, and `\u4F5C\u4E1A` where `\u4F5C\u696D` was
   intended. Japanese text produced Chinese-only forms, which no Japanese reader
   proofreads as non-Japanese.
3. **Kanji replaced by a Latin token.** `... \u5931\u6557.identifier ...` where a
   noun such as `\u30B7\u30CA\u30EA\u30AA` was intended.
4. **Injected Latin word mid-sentence.** `\u7A7A\u767D.arguments \u542B\u3093\u3060`.
5. **Duplicated kana.** `\u518D\u8A66\u884C\u3057\u3066\u3057\u3066` (a trailing
   `\u3057\u3066` repeated), produced while repairing corruption #1.
6. **Chinese grammatical particle.** `Kysely \u7684\u300C` (Chinese possessive) where
   `Kysely \u306E\u300C` was intended. Note `\u7684` is also _legitimate_ Japanese
   inside words such as `\u76EE\u7684`, `\u660E\u793A\u7684`, and `\u7D44\u7E92\u7684` — so a
   blanket replacement is wrong and the check has to be context-aware.

Classes 2 and 6 are the dangerous ones: a Japanese reader skims past them because
every character is a real character.

## Pre-existing corruption this walkthrough found

The scan turned up instances already committed on `main`, none of them in the
drizzle branch's diff:

- `docs/reports/walkthrough-2026-09-26-note-tags.md` lines 19 and 72 (Hangul)
- `docs/tech-debt/2026-09-26-note-tags.md` line 11 (Hangul)
- `docs/reports/org-manifest-agents-2026-08-24.md` line 42 (U+FFFD)
- `docs/evidence/adversarial-review-keymap-customization.md` line 15 (U+FFFD; `docs/evidence/` is gitignored)

These are left as-is: they are outside the migration's diff, and folding a
repo-wide text cleanup into an ORM migration would hurt reviewability and
rollback.

## Suggested direction (not implemented)

Two complementary checks, because neither alone is sufficient:

1. **Extend the existing hook with a script-membership check.** For files under a
   Japanese-text path, flag any Hangul syllable (`U+AC00`-`U+D7A3`,
   `U+1100`-`U+11FF`, `U+3130`-`U+318F`). Korean and Japanese text are never mixed
   in this repo's docs, so this is a low-false-positive signal.
2. **Add a repo-wide scanner** (`scripts/check-text-integrity.sh`, wired into
   `check-template.sh` so CI enforces it) that reports:
   - U+FFFD anywhere
   - Hangul syllables in tracked Markdown
   - a curated list of simplified-only forms that are not valid Japanese
     (`\u8BB0\u8F7D`, `\u4F5C\u4E1A`, `\u8BB0\u5F55`, ...)
   - a CJK/Latin adjacency heuristic, with an allowlist for the legitimate cases
     (`audit`, `harness`, `settings`, `install`, `latest`, ...)

Gate 2 is the one that matters for CI, because the PostToolUse hook only protects
edits made inside a Claude Code session. Committed text from any other source, or
merged from a branch, is only caught by a tracked check.

Keep the U+FFFD path exactly as it is; it is correct and its allowlist
(`.claude/hooks/mojibake-allowlist`) is the right shape to extend.

## Note on writing Japanese in this repo

Until the checks above land, treat generated Japanese as untrusted output and
verify it before committing. What actually caught every instance listed here:

```sh
# U+FFFD
grep -c $'\xef\xbf\xbd' <file>

# Hangul syllables + U+FFFD, with context
python3 -c "
import re, sys
t = open(sys.argv[1], encoding='utf-8').read()
for n, l in enumerate(t.split(chr(10)), 1):
    if chr(0xFFFD) in l: print(f'FFFD   {n}')
    for m in re.finditer(r'[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]', l):
        j = m.start(); print(f'HANGUL {n}  ...{l[max(0,j-18):j+18]}...')
" <file>
```

Print **codepoints** (`U+XXXX`), not the rendered glyphs, when diagnosing. The
terminal renders Hangul and Japanese in the same cell width, which makes
`\uACB4\uBD80` and `\u540C\u3057` easy to confuse at a glance. A regex written as a
Python **raw** string (`r'\uAC00'`) does not expand the escape and silently
matches nothing — that cost a debugging cycle here too.
