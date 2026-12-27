English | [日本語](CONTRIBUTING.ja.md)

# Contributing to Notia

Thanks for your interest in contributing! Bug reports, feature ideas and pull requests are all welcome.

## Reporting issues

- Search existing issues before opening a new one.
- For bugs, include your OS, Notia version, steps to reproduce, and expected vs. actual behavior.
- Don't include personal notes or sensitive vault contents in reports.

## Development setup

Requirements: Node.js, [Vite+](https://viteplus.dev/) (`vp`), and git.

```sh
vp install
vp run dev:desktop   # Electron app
vp run dev:www       # marketing / download site
```

See the [README](README.md) for the full list of commands.

## Before opening a pull request

Run these from the repository root and make sure they pass:

```sh
vp run format:check
vp run lint
vp run typecheck:desktop
vp run test:desktop
```

## Pull request guidelines

- Keep each PR focused on one change.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages and PR titles (e.g. `feat: ...`, `fix: ...`, `docs: ...`).
- If you change behavior, update `README.md` and `README.ja.md` as well.
- Add or update tests where it makes sense.
- For larger changes, open an issue first to discuss the approach.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
