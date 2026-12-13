/**
 * Vault session service: owns the active vault root for the main process.
 *
 * Opening a vault runs the one-time DB→vault export, rebuilds the derived
 * search index, initializes a git repository when needed, and starts the
 * filesystem watcher. Later slices wire this to IPC; keeping it Electron-free
 * is what makes it unit-testable in plain node.
 *
 * Pinned semantics:
 *
 * - `open(root)` is sequential and re-entrant-safe: it closes any previous
 *   watcher, runs the idempotent migration, rebuilds the index, then watches.
 * - A watcher change triggers a full index rebuild (v1 simplicity; incremental
 *   indexing is future work) followed by `options.onChanged`. Overlapping
 *   rebuilds are coalesced into at most one extra run — never run twice at
 *   once.
 * - Rebuild failures on the watcher path are logged and swallowed so a
 *   transient fs error cannot crash the main process; a fatal failure from
 *   `open()` itself may reject.
 * - Every change (app write or external edit) also schedules one debounced
 *   auto-commit that snapshots the whole vault (`git add -A` + commit). The
 *   root is `git init`ed when it is not already a repository; when git is
 *   unavailable a single warning is logged and commits are skipped entirely.
 *   Commit failures are logged and swallowed, and overlapping commits are
 *   coalesced into at most one extra run.
 * - `close()` stops the watcher (idempotent), clears any pending commit, and
 *   clears the root.
 */

import type { DatabaseSync } from 'node:sqlite';

import { commitAll, ensureRepo, isGitAvailable } from './git';
import { migrateDatabaseToVault } from './migrate';
import { rebuildVaultIndex } from './vault-index';
import { ensureTemplatesDir } from './vault-repository';
import { startVaultWatcher, type VaultWatcher } from './watcher';

/** Delay before a scheduled vault commit runs (ms). */
const DEFAULT_COMMIT_DEBOUNCE_MS = 2500;

/**
 * Whether a watcher-reported path can change the derived index. `''` means
 * "unknown — rescan everything"; `.notia/` (templates, tag registry) does not
 * contribute notes and is excluded from the full rebuild.
 */
function affectsIndex(relPath: string): boolean {
  return (
    relPath === '' || (relPath !== '.notia' && !relPath.startsWith('.notia/'))
  );
}

export interface VaultService {
  /** Active vault root, or `null` before `open`/after `close`. */
  getRoot(): string | null;
  /** Whether a vault is currently open. */
  isOpen(): boolean;
  /**
   * Whether the system `git` binary was available at `open()` time, i.e.
   * whether auto-commit is enabled for the current vault. UI surfaces this
   * so the user knows commits are silently disabled on git-less machines.
   */
  isGitEnabled(): boolean;
  /**
   * Close any current vault, run the idempotent DB→vault migration, rebuild
   * the index, and start watching.
   */
  open(root: string): Promise<void>;
  /** Stop watching. The index is left as-is. */
  close(): void;
}

export interface VaultServiceOptions {
  db: DatabaseSync;
  onChanged?: (relPaths: string[]) => void;
  /** Debounce window (ms) before a scheduled auto-commit fires (default 2500). */
  commitDebounceMs?: number;
}

export function createVaultService(options: VaultServiceOptions): VaultService {
  const { db, onChanged } = options;
  const commitDebounceMs =
    options.commitDebounceMs ?? DEFAULT_COMMIT_DEBOUNCE_MS;

  let currentRoot: string | null = null;
  let watcher: VaultWatcher | null = null;
  let activeRebuild: Promise<void> | null = null;
  let rebuildQueued = false;
  let gitEnabled = false;
  let warnedNoGit = false;
  let commitTimer: NodeJS.Timeout | null = null;
  let activeCommit: Promise<void> | null = null;
  let commitQueued = false;

  /**
   * v1 simplicity: every filesystem change triggers a full rebuild. Incremental
   * (mtime-based) indexing is future work.
   */
  const rebuild = async (root: string): Promise<void> => {
    try {
      await rebuildVaultIndex(db, root);
    } catch (error) {
      // A transient fs error must never crash the main process.
      console.error('[vault-service] index rebuild failed:', error);
    }
  };

  const drainRebuilds = async (root: string): Promise<void> => {
    await rebuild(root);
    // A change that arrived mid-rebuild only needs one more pass: it is a full
    // scan, so it already encompasses every coalesced event.
    while (rebuildQueued) {
      rebuildQueued = false;
      await rebuild(root);
    }
  };

  /** Snapshot the vault unless the service is closed or git is disabled. */
  const runCommit = async (root: string): Promise<void> => {
    if (!gitEnabled || currentRoot !== root) return;
    try {
      const result = await commitAll(root, commitMessage());
      if (result.committed) {
        console.log(
          `[vault-service] auto-committed ${result.hash ?? ''} in ${root}`,
        );
      }
    } catch (error) {
      // A failed commit (locked index, rejecting hook, …) must never crash the
      // main process; the next change schedules a retry.
      console.error('[vault-service] auto-commit failed:', error);
    }
  };

  const drainCommits = async (root: string): Promise<void> => {
    await runCommit(root);
    // A schedule that arrived mid-commit only needs one more pass.
    while (commitQueued) {
      commitQueued = false;
      await runCommit(root);
    }
  };

  /** (Re)arm the single debounced commit timer for `root`. */
  const scheduleCommit = (root: string): void => {
    if (!gitEnabled) return;
    if (commitTimer !== null) clearTimeout(commitTimer);
    commitTimer = setTimeout(() => {
      commitTimer = null;
      if (currentRoot !== root || !gitEnabled) return;
      if (activeCommit !== null) {
        commitQueued = true;
        return;
      }
      activeCommit = drainCommits(root).finally(() => {
        activeCommit = null;
      });
    }, commitDebounceMs);
    // Never keep the process alive solely for a pending commit.
    commitTimer.unref();
  };

  const handleWatcherChange = (root: string, relPaths: string[]): void => {
    scheduleCommit(root);
    // `.notia/` holds presentation metadata (templates, tags.json). It is
    // notified so the renderer can refresh, but never forces a full vault
    // rescan: only `.md` files under the vault affect the index.
    if (!relPaths.some(affectsIndex)) {
      if (currentRoot === root) onChanged?.(relPaths);
      return;
    }
    if (activeRebuild !== null) {
      rebuildQueued = true;
      return;
    }
    activeRebuild = drainRebuilds(root).finally(() => {
      activeRebuild = null;
    });
    void activeRebuild.then(() => {
      // Ignore a rebuild that finished after the vault was closed or switched.
      if (currentRoot === root) onChanged?.(relPaths);
    });
  };

  const close = (): void => {
    watcher?.stop();
    watcher = null;
    currentRoot = null;
    rebuildQueued = false;
    gitEnabled = false;
    if (commitTimer !== null) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
  };

  const open = async (root: string): Promise<void> => {
    close();
    // Let any watcher-driven rebuild of the previous root finish so rebuilds
    // never overlap.
    if (activeRebuild !== null) await activeRebuild;
    await migrateDatabaseToVault(db, root);
    await rebuildVaultIndex(db, root);

    // Ensure templates directory exists.
    await ensureTemplatesDir(root);

    // Probe git before `ensureRepo` so a machine without git cannot make
    // `open()` reject: commits are simply disabled (AC5 fallback).
    gitEnabled = await isGitAvailable();
    if (gitEnabled) {
      await ensureRepo(root);
    } else if (!warnedNoGit) {
      warnedNoGit = true;
      console.warn(
        '[vault-service] git not found; vault auto-commit is disabled',
      );
    }

    currentRoot = root;
    watcher = startVaultWatcher(root, {
      onChange: (relPaths) => handleWatcherChange(root, relPaths),
    });
    // Capture the migration/index result (and any open-time writes) once.
    scheduleCommit(root);
  };

  return {
    getRoot: () => currentRoot,
    isOpen: () => currentRoot !== null,
    isGitEnabled: () => gitEnabled,
    open,
    close,
  };
}

/** Local-time `YYYY-MM-DD HH:mm:ss` stamp for auto-commit messages. */
function commitMessage(): string {
  return `chore: autosave ${formatTimestamp(new Date())}`;
}

/** Local-time `YYYY-MM-DD HH:mm:ss` stamp. */
function formatTimestamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return `${day} ${time}`;
}
