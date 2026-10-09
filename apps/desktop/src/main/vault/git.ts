/**
 * Minimal wrapper over the system `git` binary for vault auto-commit.
 *
 * The vault is the source of truth and the app snapshots it into a local git
 * repository so the change history survives outside the app (AC5). Every call
 * shells out to the user's own `git` via `execFile` with an argument array —
 * never a shell string — so paths with spaces or non-ASCII characters are
 * safe. There is no `push`/`pull` and no bundling: this module is
 * Electron-free and dependency-free.
 *
 * Pinned semantics:
 *
 * - `isGitAvailable()` probes `git --version` and never throws; a missing
 *   binary simply yields `false`.
 * - `ensureRepo(root)` runs `git init` only when `root/.git` is absent, so an
 *   existing repository keeps its config and history untouched (idempotent).
 * - `hasUncommittedChanges(root)` reports `git status --porcelain` as
 *   trimmed-non-empty, i.e. staged, unstaged or untracked paths.
 * - `commitAll(root, message)` stages everything with `git add -A`, then
 *   commits when something is staged. With no changes it resolves to
 *   `{ committed: false }` without creating an empty commit. A commit that
 *   fails because no author identity is configured is retried once with an
 *   explicit identity so tests and fresh machines work unattended. Any other
 *   failure is rethrown as a `GitError` whose message carries git's stderr.
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export interface GitCommitResult {
  committed: boolean;
  hash?: string;
}

/** Generous cap so `status --porcelain` on a large vault cannot overflow. */
const MAX_BUFFER = 10 * 1024 * 1024;

/** Fallback identity for repositories without a configured `user.name`/`email`. */
const FALLBACK_IDENTITY = [
  '-c',
  'user.name=Note App',
  '-c',
  'user.email=note-app@localhost',
] as const;

/**
 * Git's "who are you?" failures across versions and operations. Used to decide
 * whether a failed commit is worth retrying with `FALLBACK_IDENTITY`.
 */
const IDENTITY_ERROR =
  /(identity unknown|unable to auto-detect email address|please tell me who you are)/i;

/** A non-zero `git` exit, carrying the captured stderr for callers/logs. */
class GitError extends Error {
  constructor(
    readonly args: readonly string[],
    readonly stderr: string,
    detail: string,
  ) {
    super(`git ${args.join(' ')} failed: ${detail}`);
    this.name = 'GitError';
  }
}

/**
 * Run `git <args>` in `cwd` (defaults to the process cwd) and resolve its
 * stdout. Rejects with a `GitError` that includes git's stderr on failure.
 */
function runGit(args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      { cwd, encoding: 'utf8', maxBuffer: MAX_BUFFER },
      (error, stdout, stderr) => {
        if (error !== null) {
          const detail = stderr.trim() !== '' ? stderr.trim() : error.message;
          reject(new GitError(args, stderr, detail));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

/** Whether the system `git` binary can be executed. Never throws. */
export async function isGitAvailable(): Promise<boolean> {
  try {
    await runGit(['--version']);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a git repository at `root` unless one already exists. An existing
 * repository (a `.git` directory or file, e.g. a worktree) is left untouched,
 * so history and config are never destroyed.
 */
export async function ensureRepo(root: string): Promise<void> {
  if (existsSync(join(root, '.git'))) return;
  await runGit(['init'], root);
}

/** Whether `git status --porcelain` reports anything in `root`. */
export async function hasUncommittedChanges(root: string): Promise<boolean> {
  const output = await runGit(['status', '--porcelain'], root);
  return output.trim() !== '';
}

/**
 * Stage every change (`git add -A`) and commit it as one snapshot.
 *
 * Resolves to `{ committed: false }` when the working tree is already clean
 * (no empty commit), otherwise `{ committed: true, hash }` with the new HEAD.
 * A missing author identity is retried once with a fallback identity; other
 * failures reject with a `GitError` carrying git's stderr.
 */
export async function commitAll(
  root: string,
  message: string,
): Promise<GitCommitResult> {
  await runGit(['add', '-A'], root);
  if (!(await hasUncommittedChanges(root))) {
    return { committed: false };
  }

  try {
    await runGit(['commit', '-m', message], root);
  } catch (error) {
    if (!(error instanceof GitError) || !IDENTITY_ERROR.test(error.stderr)) {
      throw error;
    }
    await runGit([...FALLBACK_IDENTITY, 'commit', '-m', message], root);
  }

  const hash = (await runGit(['rev-parse', 'HEAD'], root)).trim();
  return { committed: true, hash };
}
