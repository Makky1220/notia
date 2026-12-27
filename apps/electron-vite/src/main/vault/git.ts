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
 * - `getStatus(root)` uses `git status --porcelain=v1 -z` (NUL-separated) so
 *   non-ASCII paths and rename/copy pairs are parsed correctly.
 * - `getLog(root)` resolves to an empty array when the repository has no
 *   commits yet instead of throwing.
 * - `commit(root, message)` rejects an empty/whitespace-only message.
 * - `discardFile(root, path)` branches on file status: untracked files are
 *   removed with `git clean -f`, newly added (staged) files are removed with
 *   `git rm -f`, and everything else is restored with `git restore`.
 * - `unstageFile(root, path)` is a no-op when the repository has no HEAD yet.
 */

import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

export interface GitCommitResult {
  committed: boolean;
  hash?: string;
}

/** One file's status as reported by `git status --porcelain=v1 -z`. */
export interface GitFileStatus {
  path: string;
  /** Two-column XY status: index (staged) then working tree (unstaged). */
  xy: string;
  /** File is staged in the index (X column is not ' ' or '?'). */
  staged: boolean;
  /** Working tree has been modified since the index (Y column is 'M'). */
  worktreeModified: boolean;
  /** Index differs from HEAD (X column is 'M'). */
  stagedModified: boolean;
  /** File is newly added (X or Y column is 'A'). */
  added: boolean;
  /** File is deleted (X or Y column is 'D'). */
  deleted: boolean;
  /** File is untracked (XY is '??'). */
  untracked: boolean;
  /** File is renamed (X or Y column is 'R'). */
  renamed: boolean;
  /** File is copied (X or Y column is 'C'). */
  copied: boolean;
  /** File type changed (X or Y column is 'T'). */
  typechanged: boolean;
  /** File is unmerged (X and Y columns are both in {A, U, D}). */
  unmerged: boolean;
  /** For rename/copy entries, the original path (where it was renamed from). */
  originalPath?: string;
}

/** One commit entry from `git log`. */
export interface GitCommit {
  hash: string;
  shortHash: string;
  subject: string;
  authorName: string;
  authorEmail: string;
  date: string;
}

/** Parses one `git status --porcelain=v1` record (a single path). */
function parsePorcelainRecord(record: string): GitFileStatus | null {
  if (record.length < 3) return null;
  const xy = record.slice(0, 2);
  // Rename/copy records may carry a similarity score prefix (e.g. "R 100 old").
  const path =
    xy.includes('R') || xy.includes('C')
      ? record.slice(3).replace(/^\d+ /, '')
      : record.slice(3);
  const [indexStatus, worktreeStatus] = xy.split('') as [string, string];
  return {
    path,
    xy,
    /** File is staged in the index (X column is not ' ' or '?'). */
    staged: indexStatus !== ' ' && indexStatus !== '?',
    /** Working tree has been modified since the index (Y column is 'M'). */
    worktreeModified: worktreeStatus === 'M',
    /** Index differs from HEAD (X column is 'M'). */
    stagedModified: indexStatus === 'M',
    /** File is newly added (X or Y column is 'A'). */
    added: worktreeStatus === 'A' || indexStatus === 'A',
    /** File is deleted (X or Y column is 'D'). */
    deleted: worktreeStatus === 'D' || indexStatus === 'D',
    /** File is untracked (XY is '??'). */
    untracked: xy === '??',
    /** File is renamed (X or Y column is 'R'). */
    renamed: indexStatus === 'R' || worktreeStatus === 'R',
    /** File is copied (X or Y column is 'C'). */
    copied: indexStatus === 'C' || worktreeStatus === 'C',
    /** File type changed (X or Y column is 'T'). */
    typechanged: indexStatus === 'T' || worktreeStatus === 'T',
    /** File is unmerged (X and Y columns are both in {A, U, D}). */
    unmerged:
      ['A', 'U', 'D'].includes(indexStatus) &&
      ['A', 'U', 'D'].includes(worktreeStatus),
  };
}

/** Generous cap so `status --porcelain`/`log`/`diff` on a large vault cannot overflow. */
const MAX_BUFFER = 10 * 1024 * 1024;

/** Fallback identity for repositories without a configured `user.name`/`email`. */
const FALLBACK_IDENTITY = [
  '-c',
  'user.name=Notia',
  '-c',
  'user.email=notia@localhost',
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
 * Stdout is returned as-is (no trimming) so callers can split on NUL or
 * newlines themselves.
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

/**
 * List changed files in `root` via `git status --porcelain=v1 -z`.
 * Resolves to an empty array when the working tree is clean.
 *
 * NUL-separated output avoids mangling non-ASCII paths and preserves
 * rename/copy pairs. Rename/copy records span two NUL-separated tokens
 * ("XY new\0old"), so tokens that do not begin with a status column are
 * treated as the source path of the preceding rename/copy record.
 */
export async function getStatus(root: string): Promise<GitFileStatus[]> {
  const output = await runGit(['status', '--porcelain=v1', '-z'], root);
  if (output.length === 0) return [];
  const records = output.split('\0').filter((r) => r.length > 0);
  const statuses: GitFileStatus[] = [];
  let current: GitFileStatus | null = null;
  for (const record of records) {
    const isNewRecord = record.length >= 3 && /^[ MADRCU!?]{2} /.test(record);
    if (isNewRecord) {
      if (current) statuses.push(current);
      current = parsePorcelainRecord(record);
    } else if (current) {
      // Continuation path of a rename/copy record ("XY dst\0src\0").
      current.originalPath = record;
      statuses.push(current);
      current = null;
    }
  }
  if (current) statuses.push(current);
  return statuses;
}

/**
 * List recent commits in `root` via `git log`.
 * `limit` caps the number of returned commits (default 50).
 *
 * Resolves to an empty array when the repository has no commits yet.
 * Dates are emitted in ISO 8601 (`%aI`) so they are locale-independent.
 */
export async function getLog(root: string, limit = 50): Promise<GitCommit[]> {
  let output: string;
  try {
    output = await runGit(
      ['log', `-n`, String(limit), '--format=%H%x00%s%x00%an%x00%ae%x00%aI'],
      root,
    );
  } catch {
    // `git log` fails with "does not have any commits yet" on a fresh repo.
    return [];
  }
  if (output.trim() === '') return [];
  // One commit per line, fields separated by NUL.
  return output
    .trim()
    .split('\n')
    .map((line) => {
      const fields = line.split('\u0000');
      if (fields.length < 5) return null;
      const [hash, subject, authorName, authorEmail, date] = fields;
      return {
        hash: hash.trim(),
        shortHash: hash.trim().slice(0, 7),
        subject,
        authorName,
        authorEmail,
        date,
      };
    })
    .filter((entry): entry is GitCommit => entry !== null);
}

/**
 * Show the unified diff for `path` (or all changes when `path` is omitted).
 * `cached` requests the diff against the index (`git diff --cached`) so
 * staged changes are visible too. Resolves to an empty string when there is
 * no diff for the given path.
 */
export async function getDiff(
  root: string,
  path?: string,
  cached = false,
): Promise<string> {
  const args = ['diff'];
  if (cached) args.push('--cached');
  args.push('--');
  if (path) args.push(path);
  return runGit(args, root);
}

/** Stage a single file (`git add -- <path>`). */
export async function stageFile(root: string, path: string): Promise<void> {
  await runGit(['add', '--', path], root);
}

/**
 * Unstage a single file (`git restore --staged -- <path>`).
 *
 * Is a no-op when the repository has no HEAD yet (fresh repo with no commits),
 * because `git restore --staged` requires a reference to reset against.
 */
export async function unstageFile(root: string, path: string): Promise<void> {
  try {
    await runGit(['rev-parse', '--verify', 'HEAD'], root);
  } catch {
    // No HEAD yet: nothing to unstage against.
    return;
  }
  await runGit(['restore', '--staged', '--', path], root);
}

/**
 * Discard a file's changes, branching on its status:
 *
 * - Untracked (`??`): remove with `git clean -f -- <path>`.
 * - Newly added and staged (`A `): remove from index and working tree with
 *   `git rm -f -- <path>`.
 * - Anything else: unstage (`git restore --staged`) then restore the working
 *   tree (`git restore`).
 */
export async function discardFile(root: string, path: string): Promise<void> {
  const statuses = await getStatus(root);
  const status = statuses.find((s) => s.path === path);
  if (!status) return;

  if (status.untracked) {
    await runGit(['clean', '-f', '--', path], root);
    return;
  }

  if (status.added && status.staged) {
    await runGit(['rm', '-f', '--', path], root);
    return;
  }

  await runGit(['restore', '--staged', '--', path], root);
  await runGit(['restore', '--', path], root);
}

/**
 * Validate that `path` is inside `root`. Both absolute and relative paths are
 * accepted; relative paths are resolved against `root` before the boundary
 * check. Throws when `path` escapes `root` (e.g. absolute paths outside the
 * vault or `../` traversal).
 */
function validatePathInRoot(root: string, path: string): string {
  const resolved = resolve(root, path);
  const rel = relative(root, resolved);
  if (rel.startsWith('..') || rel.startsWith(sep)) {
    throw new Error(`path is outside vault root: ${path}`);
  }
  return path;
}

/**
 * Commit currently staged changes with `message`.
 *
 * Resolves to `{ committed: false }` when nothing is staged (no empty commit),
 * otherwise `{ committed: true, hash }`. A missing author identity is retried
 * once with `FALLBACK_IDENTITY`; other failures reject with a `GitError`.
 * An empty or whitespace-only message resolves to `{ committed: false }`.
 */
export async function commit(
  root: string,
  message: string,
): Promise<GitCommitResult> {
  if (!message.trim()) {
    return { committed: false };
  }

  // Check status porcelain for staged entries (no empty commit when clean).
  const statuses = await getStatus(root);
  if (!statuses.some((s) => s.staged)) {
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

/**
 * Whether `path` is inside `root`. Accepts both absolute and relative paths
 * (relative paths are resolved against `root`). Exported for IPC-layer
 * validation.
 */
export function isPathInVault(root: string, path: string): boolean {
  try {
    validatePathInRoot(root, path);
    return true;
  } catch {
    return false;
  }
}
