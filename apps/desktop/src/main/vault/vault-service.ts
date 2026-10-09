/**
 * Vault session service: owns the active vault root for the main process.
 *
 * Opening a vault runs the one-time DB→vault export, rebuilds the derived
 * search index, and starts the filesystem watcher. Later slices wire this to
 * IPC; keeping it Electron-free is what makes it unit-testable in plain node.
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
 * - `close()` stops the watcher (idempotent) and clears the root.
 */

import type { DatabaseSync } from 'node:sqlite';

import { migrateDatabaseToVault } from './migrate';
import { rebuildVaultIndex } from './vault-index';
import { startVaultWatcher, type VaultWatcher } from './watcher';

export interface VaultService {
  /** Active vault root, or `null` before `open`/after `close`. */
  getRoot(): string | null;
  /** Whether a vault is currently open. */
  isOpen(): boolean;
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
}

export function createVaultService(options: VaultServiceOptions): VaultService {
  const { db, onChanged } = options;

  let currentRoot: string | null = null;
  let watcher: VaultWatcher | null = null;
  let activeRebuild: Promise<void> | null = null;
  let rebuildQueued = false;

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

  const handleWatcherChange = (root: string, relPaths: string[]): void => {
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
  };

  const open = async (root: string): Promise<void> => {
    close();
    // Let any watcher-driven rebuild of the previous root finish so rebuilds
    // never overlap.
    if (activeRebuild !== null) await activeRebuild;
    await migrateDatabaseToVault(db, root);
    await rebuildVaultIndex(db, root);
    currentRoot = root;
    watcher = startVaultWatcher(root, {
      onChange: (relPaths) => handleWatcherChange(root, relPaths),
    });
  };

  return {
    getRoot: () => currentRoot,
    isOpen: () => currentRoot !== null,
    open,
    close,
  };
}
