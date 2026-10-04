# Project Guidelines

## Git Commit Rules

- **CRITICAL**: All commit messages must strictly follow the **Conventional Commits** specification.
- **Format**: `<type>(<scope>): <description>` (e.g., `feat(auth): add login validation`, `fix(ui): resolve padding issue`)
- Allowed types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`, `ci`, `wip`. `scripts/commit-msg-guard.sh` enforces this list on every commit, so it is the source of truth. `Revert <header>` is also accepted (the guard short-circuits revert subjects).
- When generating or proposing commit messages, align with this standard. Do not use generic messages like "update code".

## Development Commands

- **Install**: `pnpm install`
- **Dev**: `pnpm run dev` (Turbo; or `pnpm --filter @note-app/desktop dev` / `pnpm --filter @note-app/backend dev`)
- **Build**: `pnpm run build`
- **Format**: `pnpm run format`
- **Format:Check**: `pnpm run format:check`
- **Lint**: `pnpm run lint`
- **Typecheck**: `pnpm run typecheck`
- **Test**: `pnpm run test`

<!-- BEGIN RALPH MANAGED (ralph:agents-md) -->

## Mission

Build coding-agent workflows that are:

- reliable
- inspectable
- evidence-backed
- easy to extend
- cheap by default, richer only when needed

## Primary loop

This project ships two independent execution surfaces:

- **development harness** — the interactive standard flow below, used for all spec/plan/work/review changes.
- **org runtime** — autonomous multi-seat execution (`ralph org spawn/send/wait/...`) for tasks that need a coordinating `lead` plus role seats running outside a single interactive session.

The development harness:

1. Spec (auto, optional — refines vague ideas into detailed specifications via decision-tree questioning, codebase exploration, web research, and user clarification)
2. Plan (auto — ensures a clean-base task worktree, creates plan) [+ optional Codex plan advisory]
3. Work (auto — resumes task worktree, interactive implementation)
4. Self-review (auto — via `reviewer` subagent, or pipeline-internal)
5. Verify (auto — via `verifier` subagent, or pipeline-internal)
6. Test (auto — via `tester` subagent, or pipeline-internal)
7. Sync-docs (auto — via `doc-maintainer` subagent, or pipeline-internal)
8. Cross-review (auto, optional — cross-model second opinion via the other agent: Claude → Codex; Codex → Claude)
9. PR (auto — includes hand-off)
10. CI verify + human merge

All repo writes in spec/plan/work flows must happen inside a task worktree
created from a clean default branch.

## Source of truth

- Repo files beat memory
- Versioned docs beat chat history
- Deterministic scripts beat informal promises
- Evidence beats confidence statements

## Verification & test contracts

Key rule: never say "done" without saying what was verified and what remains unverified. Tests must pass before PR creation.

## Hard rules

- Keep this file short
- Keep `CLAUDE.md` short
- Move detailed topic guidance into `.claude/rules/ralph/`
- Move step-by-step workflows into `.claude/skills/`
- Promote repeated mistakes into hooks, tests, CI, or scripts
- Do not expand plans into brittle low-level instructions unless the task truly needs it
- Keep names grep-able and boundaries explicit
- Update docs when behavior, contracts, or workflows change

Detailed topic guidance lives in `.claude/rules/ralph/`; step-by-step
workflows live in `.claude/skills/`.
<!-- END RALPH MANAGED -->

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
