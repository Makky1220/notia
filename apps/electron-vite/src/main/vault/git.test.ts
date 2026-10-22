import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  commitAll,
  ensureRepo,
  hasUncommittedChanges,
  isGitAvailable,
} from './git';

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-git-'));
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

/** Run `git <args>` in `root` and resolve stdout (rejects with stderr). */
function git(cwd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      { cwd, encoding: 'utf8' },
      (error, stdout, stderr) => {
        if (error !== null) {
          reject(new Error(`git ${args.join(' ')} failed: ${stderr}`));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

async function write(rel: string, content: string): Promise<void> {
  await fs.writeFile(path.join(root, rel), content, 'utf-8');
}

describe('git', () => {
  it('detects the system git binary', async () => {
    await expect(isGitAvailable()).resolves.toBe(true);
  });

  it('creates a repository once and preserves existing history', async () => {
    await ensureRepo(root);
    await expect(fs.stat(path.join(root, '.git'))).resolves.toBeDefined();

    await write('note.md', '# one');
    await commitAll(root, 'chore: add note');
    const headBefore = (await git(root, ['rev-parse', 'HEAD'])).trim();

    // A second call must not re-init or disturb the existing repository.
    await ensureRepo(root);

    const headAfter = (await git(root, ['rev-parse', 'HEAD'])).trim();
    expect(headAfter).toBe(headBefore);
  });

  it('reports uncommitted changes before commit and none after', async () => {
    await ensureRepo(root);
    await write('note.md', '# one');
    await expect(hasUncommittedChanges(root)).resolves.toBe(true);

    await commitAll(root, 'chore: add note');
    await expect(hasUncommittedChanges(root)).resolves.toBe(false);
  });

  it('commits a new file and reports no changes on a second run', async () => {
    await ensureRepo(root);
    await write('note.md', '# hello');

    const first = await commitAll(root, 'chore: add note');
    expect(first.committed).toBe(true);
    expect(first.hash).toMatch(/^[0-9a-f]{7,64}$/);

    const log = await git(root, ['log', '--oneline']);
    expect(log).toContain('chore: add note');
    const show = await git(root, ['show', '--stat', 'HEAD']);
    expect(show).toContain('note.md');

    const second = await commitAll(root, 'chore: nothing to do');
    expect(second).toEqual({ committed: false });
  });

  it('records a deletion of a tracked file', async () => {
    await ensureRepo(root);
    await write('gone.md', 'temporary');
    await commitAll(root, 'chore: add gone');

    await fs.rm(path.join(root, 'gone.md'));

    const result = await commitAll(root, 'chore: remove gone');
    expect(result.committed).toBe(true);

    const show = await git(root, [
      'show',
      '--name-status',
      '--format=',
      'HEAD',
    ]);
    expect(show).toMatch(/^D\tgone\.md$/m);
  });
});
