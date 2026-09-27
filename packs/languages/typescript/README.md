# TypeScript pack

Default verification order:

- package manager install assumptions already satisfied
- lint
- typecheck
- test

Customize this pack if your repo uses:

- pnpm workspaces
- turbo, nx, or custom monorepo commands
- vitest, jest, playwright, or framework-specific tools

When a root `turbo.json` is present, this pack verifies only `.` so Turbo
orchestrates workspace packages once (avoids double-running leaf scripts).
