/**
 * Debounced recursive filesystem watcher over a markdown vault.
 *
 * `startVaultWatcher` wraps `fs.watch(root, { recursive: true })` and reports
 * batches of changed vault-relative POSIX paths to a caller-supplied
 * `onChange`. It is the mechanism behind "external editor edits show up in the
 * app" (acceptance criterion AC3): the consumer rescans/reindexes the reported
 * paths.
 *
 * Pinned semantics:
 *
 * - Events are debounced (default 150 ms): a burst of events coalesces into a
 *   single `onChange` call carrying a sorted, de-duplicated array of paths.
 * - A `null`/empty `filename` from `fs.watch` is reported as `''`, meaning
 *   "unknown — rescan everything".
 * - Paths that are `.git` itself, live inside `.git/`, or are a `.DS_Store`
 *   file are never reported. This stops the app's own auto-commit writes
 *   (which touch `.git/`) from feeding back into the watcher.
 * - `pause()` drops events entirely (they are not buffered) so app-initiated
 *   bulk writes stay silent; `resume()` only lets *new* events through.
 * - `stop()` is idempotent: it closes the underlying watcher, clears any
 *   pending timer and suppresses all further `onChange` calls.
 * - A throwing `onChange` consumer is logged and ignored; it can never crash
 *   or stop the watcher.
 * - If `fs.watch` cannot start (platform without recursive support, missing
 *   root), the error is rethrown with a clear message rather than silently
 *   degrading.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';

/** Handle over a running vault watcher. */
export interface VaultWatcher {
  /** Stop watching and release resources. Idempotent. */
  stop(): void;
  /** Suppress change notifications while the app performs bulk writes. */
  pause(): void;
  /** Resume notifications. */
  resume(): void;
}

export interface VaultWatcherOptions {
  /** Debounce window in ms (default 150). */
  debounceMs?: number;
  /** Called with a sorted, de-duplicated batch of changed vault-relative POSIX paths. */
  onChange(relPaths: string[]): void;
}

const DEFAULT_DEBOUNCE_MS = 150;

/**
 * Watch `root` recursively and report debounced batches of changed
 * vault-relative POSIX paths via `options.onChange`.
 *
 * @throws {Error} when the recursive watch cannot be established.
 */
export function startVaultWatcher(
  root: string,
  options: VaultWatcherOptions,
): VaultWatcher {
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const rootAbs = path.resolve(root);

  let closed = false;
  let paused = false;
  let timer: NodeJS.Timeout | null = null;
  const pending = new Set<string>();

  let watcher: fs.FSWatcher;
  try {
    // `fs.watch` only throws synchronously for a missing root on platforms
    // with a native recursive watcher (macOS FSEvents). On Linux the
    // recursive watch is set up asynchronously and reports ENOENT later, so
    // stat the root first to fail here with the clear message below on every
    // platform instead of surfacing a delayed error event.
    fs.statSync(rootAbs);
    watcher = fs.watch(rootAbs, { recursive: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `failed to start recursive filesystem watcher for ${rootAbs}: ${message}`,
    );
  }

  const flush = (): void => {
    timer = null;
    if (closed || paused || pending.size === 0) {
      pending.clear();
      return;
    }
    const relPaths = [...pending].sort();
    pending.clear();
    try {
      options.onChange(relPaths);
    } catch (error) {
      // A misbehaving consumer must not crash or stop the watcher.
      console.error('[vault-watcher] onChange callback threw:', error);
    }
  };

  const schedule = (): void => {
    if (closed || paused) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, debounceMs);
    // Never keep the process alive solely for a pending debounce.
    timer.unref();
  };

  const onEvent = (
    _eventType: string,
    filename: string | Buffer | null,
  ): void => {
    if (closed || paused) return;
    const rel = toRelativePosix(rootAbs, filename);
    if (rel === null || isIgnored(rel)) return;
    pending.add(rel);
    schedule();
  };

  watcher.on('change', onEvent);
  // Watcher errors are asynchronous; surface them without crashing the app.
  watcher.on('error', (error) => {
    console.error('[vault-watcher] watcher error:', error);
  });

  return {
    stop(): void {
      if (closed) return;
      closed = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      pending.clear();
      watcher.close();
    },
    pause(): void {
      if (closed) return;
      paused = true;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      pending.clear();
    },
    resume(): void {
      if (closed) return;
      paused = false;
    },
  };
}

/**
 * `fs.watch` filename → vault-relative POSIX path.
 *
 * Returns `''` when `filename` is `null`/empty ("unknown — rescan
 * everything"), and `null` when the event does not denote a path inside the
 * vault and should be skipped: macOS FSEvents reports a change to the watched
 * directory itself as its bare basename, which is not representable as a
 * vault-relative path.
 */
function toRelativePosix(
  rootAbs: string,
  filename: string | Buffer | null | undefined,
): string | null {
  if (filename === null || filename === undefined || filename === '') {
    return '';
  }
  const native = filename.toString();
  const abs = path.isAbsolute(native) ? native : path.resolve(rootAbs, native);
  if (abs === rootAbs || native === path.basename(rootAbs)) return null;
  return path.relative(rootAbs, abs).split(path.sep).join('/');
}

/**
 * Paths the watcher must never report: the `.git` directory (and anything
 * inside it, so auto-commit writes do not echo back) and `.DS_Store`. The
 * empty string is *not* ignored — it means "unknown, rescan everything".
 */
function isIgnored(rel: string): boolean {
  if (rel === '') return false;
  if (rel === '.git' || rel.startsWith('.git/')) return true;
  return path.posix.basename(rel) === '.DS_Store';
}
