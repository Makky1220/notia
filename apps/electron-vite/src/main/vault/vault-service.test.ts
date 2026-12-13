import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

import { migrate } from '../db/schema';
import { scanVault } from './vault-store';
import { createVaultService, type VaultService } from './vault-service';

// The watcher + git auto-commit chain can lag when the suite runs in parallel
// (other vault tests spawn `git` processes), so allow generous time instead of
// assuming a 5s wall clock.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 });

let root: string;
let roots: string[];
let db: DatabaseSync;
let service: VaultService | null;

const waitOptions = { timeout: 12_000, interval: 25 };

beforeEach(async () => {
  root = await makeRoot();
  roots = [root];
  db = new DatabaseSync(':memory:');
  migrate(db);
  service = null;
});

afterEach(async () => {
  service?.close();
  service = null;
  db.close();
  for (const dir of roots) {
    // The service's async `git` auto-commit may still hold handles inside
    // .git/ after the test observes the commit and returns, so retry the
    // cleanup instead of failing on a transient ENOTEMPTY.
    for (let attempt = 0; attempt < 10; attempt++) {
      try {
        await fs.rm(dir, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  }
});

async function makeRoot(): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), 'vault-service-'));
}

async function putFile(
  rootDir: string,
  rel: string,
  content: string,
): Promise<void> {
  const abs = path.join(rootDir, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, 'utf-8');
}

/** A valid `.md` note file with the given frontmatter id and body. */
function noteFile(id: string, body: string): string {
  return `---\nid: ${id}\n---\n${body}`;
}

function seedNote(note: {
  id: string;
  title: string;
  content?: string;
  createdAt?: number;
  updatedAt?: number;
}): void {
  db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, created_at, updated_at)
     VALUES (?, NULL, ?, ?, ?, ?)`,
  ).run(
    note.id,
    note.title,
    note.content ?? '',
    note.createdAt ?? 1000,
    note.updatedAt ?? 2000,
  );
}

function recorder(): {
  calls: string[][];
  onChanged: (relPaths: string[]) => void;
  flat: () => string[];
} {
  const calls: string[][] = [];
  return {
    calls,
    onChanged: (relPaths) => calls.push(relPaths),
    flat: () => calls.flat(),
  };
}

function countNotes(): number {
  const row = db.prepare('SELECT COUNT(*) AS n FROM notes').get() as {
    n: number;
  };
  return row.n;
}

/** Run `git <args>` in `cwd` and resolve stdout (rejects with stderr). */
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

/** Commit count on HEAD, or 0 while the repository has no commit yet. */
async function commitCount(cwd: string): Promise<number> {
  try {
    return Number((await git(cwd, ['rev-list', '--count', 'HEAD'])).trim());
  } catch {
    return 0;
  }
}

describe('createVaultService', () => {
  it('opens an empty vault and reports an empty index', async () => {
    service = createVaultService({ db });

    expect(service.isOpen()).toBe(false);
    expect(service.getRoot()).toBeNull();

    await service.open(root);

    expect(service.isOpen()).toBe(true);
    expect(service.getRoot()).toBe(root);
    expect(countNotes()).toBe(0);
  });

  it('migrates a seeded DB note into the vault and indexes it', async () => {
    seedNote({ id: 'n1', title: 'Seeded', content: 'hello body' });
    service = createVaultService({ db });

    await service.open(root);

    expect(await scanVault(root)).toContain('Seeded.md');
    const row = db
      .prepare('SELECT id, title, content FROM notes WHERE id = ?')
      .get('n1') as { id: string; title: string; content: string };
    expect(row).toEqual({ id: 'n1', title: 'Seeded', content: 'hello body' });
  });

  it('reindexes an external .md write and notifies onChanged', async () => {
    const rec = recorder();
    service = createVaultService({ db, onChanged: rec.onChanged });
    await service.open(root);

    await putFile(root, 'external.md', noteFile('ext-1', 'external body'));

    await vi.waitFor(
      () => expect(rec.flat()).toContain('external.md'),
      waitOptions,
    );
    await vi.waitFor(() => {
      const row = db
        .prepare('SELECT content FROM notes WHERE id = ?')
        .get('ext-1');
      expect(row).toEqual({ content: 'external body' });
    }, waitOptions);
  });

  it('stops delivery on close and switches root on reopen', async () => {
    const rec = recorder();
    service = createVaultService({ db, onChanged: rec.onChanged });
    await service.open(root);

    await putFile(root, 'first.md', noteFile('first-1', 'first body'));
    await vi.waitFor(
      () => expect(rec.flat()).toContain('first.md'),
      waitOptions,
    );

    service.close();
    expect(service.getRoot()).toBeNull();
    expect(service.isOpen()).toBe(false);

    const afterClose = rec.calls.length;
    await putFile(root, 'ignored.md', noteFile('ignored-1', 'ignored body'));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(rec.calls.length).toBe(afterClose);

    // Reopen with a second vault: the root switches and the index is rebuilt
    // from that vault. (The one-time migration also exports the current index
    // rows into the new vault, so both notes are present.)
    const second = await makeRoot();
    roots.push(second);
    await putFile(second, 'second.md', noteFile('second-1', 'second body'));

    await service.open(second);

    expect(service.getRoot()).toBe(second);
    const rows = db
      .prepare('SELECT id, rel_path FROM notes ORDER BY id')
      .all() as unknown as { id: string; rel_path: string | null }[];
    expect(rows).toContainEqual({ id: 'second-1', rel_path: 'second.md' });
    expect(await scanVault(second)).toContain('second.md');
  });

  it('ignores .git writes', async () => {
    const rec = recorder();
    service = createVaultService({ db, onChanged: rec.onChanged });
    await service.open(root);

    await putFile(root, 'real.md', noteFile('real-1', 'real body'));
    await vi.waitFor(
      () => expect(rec.flat()).toContain('real.md'),
      waitOptions,
    );

    const before = rec.calls.length;
    await putFile(root, '.git/config', 'x');
    await putFile(root, '.git/objects/ab/cdef', 'x');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(rec.calls.length).toBe(before);
  });

  it('notifies .notia writes without rebuilding the index', async () => {
    const rec = recorder();
    service = createVaultService({ db, onChanged: rec.onChanged });
    await service.open(root);

    // An index-only row: a full rebuild would drop it (no file backs it).
    seedNote({ id: 'stale', title: 'stale' });

    await putFile(
      root,
      '.notia/tags.json',
      JSON.stringify({ version: 1, tags: [] }),
    );

    await vi.waitFor(
      () => expect(rec.flat()).toContain('.notia/tags.json'),
      waitOptions,
    );
    // Give a hypothetical rebuild time to run before asserting it did not.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(countNotes()).toBe(1);
    expect(db.prepare('SELECT id FROM notes').get()).toEqual({ id: 'stale' });
  });

  it('auto-commits an external edit after the debounce', async () => {
    service = createVaultService({ db, commitDebounceMs: 30 });
    await service.open(root);

    await putFile(root, 'auto.md', noteFile('auto-1', 'auto body'));

    await vi.waitFor(
      async () => {
        const log = await git(root, [
          'log',
          '--format=%s',
          '--stat',
          '--',
          'auto.md',
        ]);
        expect(log).toContain('chore: autosave');
        expect(log).toContain('auto.md');
      },
      { timeout: 8000, interval: 50 },
    );
  });

  it('adds a new commit for each debounced change', async () => {
    service = createVaultService({ db, commitDebounceMs: 30 });
    await service.open(root);

    await putFile(root, 'first.md', noteFile('first-1', 'first body'));
    await vi.waitFor(
      async () => expect(await commitCount(root)).toBeGreaterThanOrEqual(1),
      { timeout: 8000, interval: 50 },
    );

    const afterFirst = await commitCount(root);
    await putFile(root, 'second.md', noteFile('second-1', 'second body'));
    await vi.waitFor(
      async () => expect(await commitCount(root)).toBeGreaterThan(afterFirst),
      { timeout: 8000, interval: 50 },
    );
  });

  it('does not commit a pending change after close', async () => {
    const rec = recorder();
    service = createVaultService({
      db,
      onChanged: rec.onChanged,
      commitDebounceMs: 1000,
    });
    await service.open(root);

    await putFile(root, 'closing.md', noteFile('closing-1', 'pending'));
    // Close once the change is observed but well before the commit debounce,
    // so a dangling timer would be the only way a commit could still land.
    await vi.waitFor(
      () => expect(rec.flat()).toContain('closing.md'),
      waitOptions,
    );
    service.close();

    await new Promise((resolve) => setTimeout(resolve, 1600));
    const log = await git(root, ['log', '--format=%s']).catch(() => '');
    expect(log).not.toContain('chore: autosave');
  });
});
