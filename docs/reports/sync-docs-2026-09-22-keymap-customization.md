# Sync-docs report: keymap customization

- Date: 2026-09-22
- Plan: docs/plans/active/2026-09-22-keymap-customization.md
- Maintainer: opencode (inline fallback — `doc-maintainer` subagent type unavailable in this harness)
- Scope: product-level doc drift after the keymap feature (no harness/script/skill changes in this work, so no harness-internal sync needed)

## Drift check result

| Doc / contract                                     | Status    | Action                                                                                                                                                                                  |
| -------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Active plan progress checklist                     | updated   | Marked review/verify/test artifacts created (report paths + short verdicts)                                                                                                             |
| `README.md`                                        | updated   | "App settings" paragraph now mentions the `keymap` field and the settings-modal Keybindings UI (JSON contract stayed accurate)                                                          |
| `docs/tech-debt/2026-08-25-settings-json-store.md` | updated   | Recorded partial payoff of the settings-store unit-test item: vitest `unit` project added + keymap pure functions covered; merge/load/save coverage and `test` script wiring still open |
| `AGENTS.md` / `CLAUDE.md`                          | unchanged | No new commands/contracts/rules introduced                                                                                                                                              |
| `.claude/rules/`, `docs/quality/*`                 | unchanged | No rule or quality-gate change                                                                                                                                                          |
| `docs/reports/README.md`                           | unchanged | General-purpose guide; no per-cycle index to update                                                                                                                                     |

## Notes

- No shortcut/keymap documentation existed elsewhere (README/docs grep); the README settings sentence was the only contract surface, now in sync.
- No harness-internal sync needed: this work changed no skills, hooks, rules, scripts, or language packs.

## Verdict

- In sync: yes (plan, README, tech-debt updated; nothing else drifted)
- Remaining: `docs/tech-debt/2026-08-25-settings-json-store.md` paydown continues to track the settings-store unit coverage gap.
