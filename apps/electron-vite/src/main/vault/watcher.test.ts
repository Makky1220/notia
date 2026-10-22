import * as fs from 'node:fs/promises';
import * as nodeFs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

import { startVaultWatcher, type VaultWatcher } from './watcher';

// `fs.watch` is wrapped so a single test can simulate Linux, where the
// recursive watch starts asynchronously and does not throw for a missing
// root. All other calls delegate to the real implementation.
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, watch: vi.fn(actual.watch) };
});

// macOS FSEvents delivery can lag when the whole suite runs in parallel (other
// vault tests spawn `git` processes), so allow generous time for events to
// arrive rather than assuming a 5s wall clock.
vi.setConfig({ testTimeout: 20_000, hookTimeout: 20_000 });

let root: string;
let watcher: VaultWatcher | null;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-watcher-'));
  watcher = null;
});

afterEach(async () => {
  watcher?.stop();
  watcher = null;
  await fs.rm(root, { recursive: true, force: true });
});

async function putFile(rel: string, content: string): Promise<void> {
  const abs = path.join(root, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, 'utf-8');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Collects each debounced `onChange` batch plus a flattened view of them. */
function recorder(): {
  calls: string[][];
  onChange: (relPaths: string[]) => void;
  flat: () => string[];
} {
  const calls: string[][] = [];
  return {
    calls,
    onChange: (relPaths) => calls.push(relPaths),
    flat: () => calls.flat(),
  };
}

const waitOptions = { timeout: 15_000, interval: 25 };

/**
 * Start the watcher under test after swallowing the stale events macOS
 * FSEvents sometimes delivers for pre-watch writes right after the recursive
 * watch attaches. A short-lived drain probe absorbs those, then the real
 * watcher starts with the requested debounce and a brief settle window.
 */
async function startWatcher(
  debounceMs: number,
  onChange: (relPaths: string[]) => void,
): Promise<void> {
  const drain = startVaultWatcher(root, {
    debounceMs: 10,
    onChange: () => {},
  });
  await new Promise((resolve) => setTimeout(resolve, 75));
  drain.stop();
  watcher = startVaultWatcher(root, { debounceMs, onChange });
  // Give FSEvents a moment to attach to the real watcher before the test
  // mutates the vault; events fired in the very first instant can be missed.
  await new Promise((resolve) => setTimeout(resolve, 50));
}

describe('startVaultWatcher', () => {
  it('reports a changed existing .md file as a vault-relative path', async () => {
    await putFile('note.md', 'v1');
    const rec = recorder();
    await startWatcher(30, rec.onChange);

    await putFile('note.md', 'v2');

    await vi.waitFor(
      () => expect(rec.flat()).toContain('note.md'),
      waitOptions,
    );
  });

  it('reports a newly created nested .md file', async () => {
    await putFile('keep.md', 'x');
    const rec = recorder();
    await startWatcher(30, rec.onChange);

    await putFile('folder/deep/created.md', 'x');

    await vi.waitFor(
      () => expect(rec.flat()).toContain('folder/deep/created.md'),
      waitOptions,
    );
  });

  it('reports de-duplicated sorted paths for rapid writes', async () => {
    const rec = recorder();
    await startWatcher(300, rec.onChange);

    await putFile('a.md', '1');
    await putFile('b.md', '1');
    await putFile('a.md', '2');

    await vi.waitFor(() => expect(rec.flat()).toContain('a.md'), waitOptions);
    await vi.waitFor(() => expect(rec.flat()).toContain('b.md'), waitOptions);

    // A path never repeats within a single batch, and every reported path is
    // one actually changed file. (macOS FSEvents may split a burst across
    // debounce windows under load, so the batches are not required to be a
    // single call.)
    for (const batch of rec.calls) {
      expect(new Set(batch).size).toBe(batch.length);
    }
    expect([...new Set(rec.calls.flat())].sort()).toEqual(['a.md', 'b.md']);
  });

  it('never reports .git or .DS_Store changes', async () => {
    await putFile('real.md', 'v1');
    const rec = recorder();
    await startWatcher(30, rec.onChange);

    await putFile('.git/config', 'x');
    await putFile('.git/objects/ab/cdef', 'x');
    await putFile('.DS_Store', 'x');
    await putFile('real.md', 'v2');

    await vi.waitFor(
      () => expect(rec.flat()).toContain('real.md'),
      waitOptions,
    );
    for (const rel of rec.flat()) {
      expect(rel).not.toBe('.git');
      expect(rel.startsWith('.git/')).toBe(false);
      expect(path.posix.basename(rel)).not.toBe('.DS_Store');
    }
  });

  it('suppresses changes while paused and lets new changes through on resume', async () => {
    const rec = recorder();
    await startWatcher(20, rec.onChange);
    const started = watcher!;

    started.pause();
    await putFile('paused.md', 'x');
    await sleep(200);
    expect(rec.calls).toEqual([]);

    started.resume();
    await putFile('live.md', 'x');
    await vi.waitFor(
      () => expect(rec.flat()).toContain('live.md'),
      waitOptions,
    );
    // Dropped events are not replayed on resume.
    expect(rec.flat()).not.toContain('paused.md');
  });

  it('stops delivery and tolerates repeated stop() calls', async () => {
    const rec = recorder();
    await startWatcher(20, rec.onChange);
    const started = watcher!;

    started.stop();
    expect(() => started.stop()).not.toThrow();

    await putFile('a.md', 'v2');
    await putFile('new.md', 'x');
    await sleep(200);
    expect(rec.calls).toEqual([]);
  });

  it('survives a throwing onChange consumer', async () => {
    await putFile('a.md', 'v1');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const received: string[] = [];
    await startWatcher(30, (relPaths) => {
      received.push(...relPaths);
      throw new Error('consumer boom');
    });

    await putFile('a.md', 'v2');
    await vi.waitFor(() => expect(received).toContain('a.md'), waitOptions);

    // The watcher must keep working after the first callback threw.
    await putFile('b.md', 'x');
    await vi.waitFor(() => expect(received).toContain('b.md'), waitOptions);

    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('rethrows a clear error when the recursive watch cannot start', () => {
    const missing = path.join(root, 'does-not-exist');
    // A missing root must fail synchronously on every platform (Linux
    // sets up the recursive watch asynchronously), so this guards the
    // explicit root stat in `startVaultWatcher`.
    expect(() => startVaultWatcher(missing, { onChange: () => {} })).toThrow(
      /recursive filesystem watcher/,
    );
    // The message must name the offending root so the failure is debuggable.
    expect(() => startVaultWatcher(missing, { onChange: () => {} })).toThrow(
      missing,
    );
  });

  it('fails synchronously for a missing root even when the platform watcher starts asynchronously', () => {
    const missing = path.join(root, 'does-not-exist');
    // Linux sets the recursive watch up asynchronously, so `fs.watch` does
    // not throw for a missing root there; simulate that to prove the root
    // check, not `fs.watch`, is what fails synchronously.
    const fakeWatcher = {
      on: () => fakeWatcher,
      close: () => {},
    } as unknown as nodeFs.FSWatcher;
    vi.mocked(nodeFs.watch).mockReturnValueOnce(fakeWatcher);
    try {
      expect(() => startVaultWatcher(missing, { onChange: () => {} })).toThrow(
        /recursive filesystem watcher/,
      );
    } finally {
      vi.mocked(nodeFs.watch).mockClear();
    }
  });
});
