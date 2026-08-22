# Project Guidelines

## Git Commit Rules

- **CRITICAL**: All commit messages must strictly follow the **Conventional Commits** specification (compatible with `cz-git`).
- **Format**: `<type>(<scope>): <description>` (e.g., `feat(auth): add login validation`, `fix(ui): resolve padding issue`)
- Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- When generating or proposing commit messages, align with this standard. Do not use generic messages like "update code".

## Development Commands

- **Install**: `pnpm install`
- **Build**: `pnpm run build`
- **Format**: `pnpm run format`
- **Format:Check**: `pnpm run format:check`
- **Lint**: `pnpm run lint`
