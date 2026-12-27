import * as path from 'node:path';

/**
 * Per-vault-root serialization for mutations that touch note tag frontmatter,
 * the tag index / registry, or a full index rebuild.
 *
 * Without this, e.g. a rename or color write can interleave with an add, or a
 * watcher-driven rebuild can re-index a snapshot taken before a tag write.
 * The queue is intentionally not re-entrant: queued tasks must not call other
 * queued entry points.
 */
const mutationQueues = new Map<string, Promise<unknown>>();

/** Run `task` after every previously queued task for `root` has settled. */
export function enqueueVaultMutation<T>(
  root: string,
  task: () => Promise<T>,
): Promise<T> {
  const key = path.resolve(root);
  const previous = mutationQueues.get(key) ?? Promise.resolve();
  // Run `task` whether the previous task resolved or rejected.
  const next = previous.then(task, task);
  let tracked: Promise<T>;
  tracked = next.finally(() => {
    if (mutationQueues.get(key) === tracked) mutationQueues.delete(key);
  });
  mutationQueues.set(key, tracked);
  return tracked;
}
