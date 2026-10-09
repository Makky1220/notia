import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startVaultWatcher, type VaultWatcher } from './watcher';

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

const waitOptions = { timeout: 5000, interval: 25 };

describe('startVaultWatcher', () => {
  it('reports a changed existing .md file as a vault-relative path', async () => {
    await putFile('note.md', 'v1');
    const rec = recorder();
    watcher = startVaultWatcher(root, {
      debounceMs: 30,
      onChange: rec.onChange,
    });

    await putFile('note.md', 'v2');

    await vi.waitFor(
      () => expect(rec.flat()).toContain('note.md'),
      waitOptions,
    );
  });

  it('reports a newly created nested .md file', async () => {
    await putFile('keep.md', 'x');
    const rec = recorder();
    watcher = startVaultWatcher(root, {
      debounceMs: 30,
      onChange: rec.onChange,
    });

    await putFile('folder/deep/created.md', 'x');

    await vi.waitFor(
      () => expect(rec.flat()).toContain('folder/deep/created.md'),
      waitOptions,
    );
  });

  it('coalesces rapid writes into one sorted, de-duplicated call', async () => {
    await putFile('a.md', '0');
    await putFile('b.md', '0');
    const rec = recorder();
    watcher = startVaultWatcher(root, {
      debounceMs: 300,
      onChange: rec.onChange,
    });

    await putFile('a.md', '1');
    await putFile('b.md', '1');
    await putFile('a.md', '2');

    await vi.waitFor(() => expect(rec.calls.length).toBe(1), waitOptions);
    expect(rec.calls[0]).toEqual(['a.md', 'b.md']);
  });

  it('never reports .git or .DS_Store changes', async () => {
    await putFile('real.md', 'v1');
    const rec = recorder();
    watcher = startVaultWatcher(root, {
      debounceMs: 30,
      onChange: rec.onChange,
    });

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
    await putFile('a.md', 'v1');
    const rec = recorder();
    watcher = startVaultWatcher(root, {
      debounceMs: 20,
      onChange: rec.onChange,
    });

    watcher.pause();
    await putFile('paused.md', 'x');
    await sleep(200);
    expect(rec.calls).toEqual([]);

    watcher.resume();
    await putFile('live.md', 'x');
    await vi.waitFor(
      () => expect(rec.flat()).toContain('live.md'),
      waitOptions,
    );
    // Dropped events are not replayed on resume.
    expect(rec.flat()).not.toContain('paused.md');
  });

  it('stops delivery and tolerates repeated stop() calls', async () => {
    await putFile('a.md', 'v1');
    const rec = recorder();
    watcher = startVaultWatcher(root, {
      debounceMs: 20,
      onChange: rec.onChange,
    });

    watcher.stop();
    expect(() => watcher?.stop()).not.toThrow();

    await putFile('a.md', 'v2');
    await putFile('new.md', 'x');
    await sleep(200);
    expect(rec.calls).toEqual([]);
  });

  it('survives a throwing onChange consumer', async () => {
    await putFile('a.md', 'v1');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const received: string[] = [];
    watcher = startVaultWatcher(root, {
      debounceMs: 30,
      onChange: (relPaths) => {
        received.push(...relPaths);
        throw new Error('consumer boom');
      },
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
    expect(() => startVaultWatcher(missing, { onChange: () => {} })).toThrow(
      /recursive filesystem watcher/,
    );
  });
});
