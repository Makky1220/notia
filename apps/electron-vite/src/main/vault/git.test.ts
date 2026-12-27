import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  commitAll,
  discardFile,
  ensureRepo,
  getDiff,
  getLog,
  getStatus,
  hasUncommittedChanges,
  isGitAvailable,
  stageFile,
  unstageFile,
  commit,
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

  it('reports modified/added/deleted/untracked files via getStatus', async () => {
    await ensureRepo(root);
    await write('note.md', '# one');
    await commitAll(root, 'chore: add note');
    await expect(getStatus(root)).resolves.toEqual([]);

    await write('note.md', '# two'); // modified, unstaged
    await write('new.md', '# new'); // untracked
    const beforeStage = await getStatus(root);
    expect(
      beforeStage.some((s) => s.path === 'note.md' && s.modified && !s.staged),
    ).toBe(true);
    expect(beforeStage.some((s) => s.path === 'new.md' && s.untracked)).toBe(
      true,
    );

    await git(root, ['add', 'new.md']); // staged added
    const afterStage = await getStatus(root);
    expect(
      afterStage.some((s) => s.path === 'new.md' && s.added && s.staged),
    ).toBe(true);

    await fs.rm(path.join(root, 'note.md')); // deleted, unstaged
    const afterDelete = await getStatus(root);
    expect(
      afterDelete.some((s) => s.path === 'note.md' && s.deleted && !s.staged),
    ).toBe(true);
  });

  it('returns recent commits via getLog', async () => {
    await ensureRepo(root);
    await write('a.md', '# a');
    await commitAll(root, 'chore: first');
    await write('b.md', '# b');
    await commitAll(root, 'chore: second');

    const log = await getLog(root);
    expect(log.length).toBeGreaterThanOrEqual(2);
    const subjects = log.map((c) => c.subject);
    expect(subjects).toContain('chore: first');
    expect(subjects).toContain('chore: second');
    for (const c of log) {
      expect(c.hash).toMatch(/^[0-9a-f]{40}$/);
      expect(c.shortHash).toBe(c.hash.slice(0, 7));
      expect(c.date).toBeTruthy();
    }
  });

  it('returns diff for a file and empty for untracked via getDiff', async () => {
    await ensureRepo(root);
    await write('note.md', '# one');
    await commitAll(root, 'chore: add note');
    await write('note.md', '# two');

    const diff = await getDiff(root, 'note.md');
    expect(diff).toContain('# one');
    expect(diff).toContain('# two');

    await write('untracked.md', '# untracked');
    const untrackedDiff = await getDiff(root, 'untracked.md');
    expect(untrackedDiff).toBe('');
  });

  it('commits with a message via commit and no-ops when clean', async () => {
    await ensureRepo(root);
    await write('note.md', '# one');
    await commitAll(root, 'chore: base');
    await write('note.md', '# two'); // modify
    await stageFile(root, 'note.md'); // stage the modification

    const first = await commit(root, 'feat: add note');
    expect(first.committed).toBe(true);
    expect(first.hash).toMatch(/^[0-9a-f]{7,64}$/);

    const log = await git(root, ['log', '--oneline']);
    expect(log).toContain('feat: add note');

    const second = await commit(root, 'feat: nothing');
    expect(second).toEqual({ committed: false });
  });

  it('stages and unstages a single file', async () => {
    await ensureRepo(root);
    await write('stage.md', '# stage');
    await stageFile(root, 'stage.md');

    const staged = await getStatus(root);
    expect(
      staged.some((s) => s.path === 'stage.md' && s.staged && s.added),
    ).toBe(true);

    await unstageFile(root, 'stage.md');
    const unstaged = await getStatus(root);
    expect(
      unstaged.some((s) => s.path === 'stage.md' && !s.staged && s.untracked),
    ).toBe(true);
  });

  it('discards working tree changes via discardFile', async () => {
    await ensureRepo(root);
    await write('discard.md', '# v1');
    await commitAll(root, 'chore: add discard');
    await write('discard.md', '# v2');

    await discardFile(root, 'discard.md');
    const content = await fs.readFile(path.join(root, 'discard.md'), 'utf8');
    expect(content).toBe('# v1');
    await expect(getStatus(root)).resolves.toEqual([]);
  });
});
