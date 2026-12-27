/**
 * `.notia/tags.json` — the tag registry.
 *
 * Notes remain the source of truth for *which* tags exist (frontmatter
 * `tags:`), but the registry is what keeps a tag alive when no note carries it
 * any more and what stores presentation metadata a note cannot hold:
 * a preset colour and the manual display order.
 *
 * Pinned semantics:
 *
 * - A missing, unreadable or malformed registry reads as an empty registry.
 *   Parsing never throws; invalid entries are dropped.
 * - Writes are atomic (temp file + rename) and serialized per vault root, so
 *   two rapid colour/reorder calls cannot interleave.
 * - Tags without any note are removed from both the index and the registry
 *   when the user edits a note's tags or purges a note. A full index rebuild
 *   never prunes the registry, so a tag that temporarily disappears during an
 *   external edit or git checkout keeps its colour and manual order. Entries
 *   for tags deleted completely outside the app therefore stay in `.notia/`
 *   as metadata (hidden from the UI until re-added or explicitly deleted).
 * - `mergeTagSummaries` returns registry order first, then DB-only tags sorted
 *   by name. The DB spelling wins for tags that still exist; registry entries
 *   without a matching DB tag are ignored (but kept on disk for restoration).
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import {
  TAG_REGISTRY_VERSION,
  emptyTagRegistry,
  parseTagRegistry,
  type TagColor,
  type TagRegistryEntry,
  type TagRegistryFile,
  type TagSummary,
} from '#shared/tag-meta';

import { listTagsWithCounts, type TagWithCounts } from '../db/repositories';

const REGISTRY_DIR = '.notia';
const REGISTRY_FILE = 'tags.json';

/** Absolute path of the registry file for a vault root. */
export function tagRegistryPath(root: string): string {
  return path.join(root, REGISTRY_DIR, REGISTRY_FILE);
}

/**
 * Per-root write queue. Each mutation reads, mutates and writes the file while
 * chained behind the previous mutation for the same root.
 */
const writeQueues = new Map<string, Promise<unknown>>();

function enqueue<T>(root: string, task: () => Promise<T>): Promise<T> {
  const key = path.resolve(root);
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  let tracked: Promise<T>;
  tracked = next.finally(() => {
    if (writeQueues.get(key) === tracked) writeQueues.delete(key);
  });
  writeQueues.set(key, tracked);
  return tracked;
}

/** Read and normalize the registry; never throws. */
export async function readTagRegistry(root: string): Promise<TagRegistryFile> {
  let raw: string;
  try {
    raw = await fs.readFile(tagRegistryPath(root), 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[tag-meta] failed to read tag registry:', error);
    }
    return emptyTagRegistry();
  }
  try {
    return parseTagRegistry(JSON.parse(raw));
  } catch (error) {
    console.warn('[tag-meta] failed to parse tag registry:', error);
    return emptyTagRegistry();
  }
}

/** Atomically write the registry (creating `.notia/` when needed). */
async function writeTagRegistry(
  root: string,
  registry: TagRegistryFile,
): Promise<void> {
  const target = tagRegistryPath(root);
  const dir = path.dirname(target);
  await fs.mkdir(dir, { recursive: true });
  const temp = path.join(
    dir,
    `.${REGISTRY_FILE}.${process.pid}.${Date.now()}.tmp`,
  );
  const payload = `${JSON.stringify(registry, null, 2)}\n`;
  await fs.writeFile(temp, payload, 'utf-8');
  try {
    await fs.rename(temp, target);
  } catch (error) {
    await fs.rm(temp, { force: true }).catch(() => {});
    throw error;
  }
}

/** Serialized read-modify-write of the registry for one vault root. */
export function updateTagRegistry(
  root: string,
  mutate: (registry: TagRegistryFile) => TagRegistryFile,
): Promise<TagRegistryFile> {
  return enqueue(root, async () => {
    const current = await readTagRegistry(root);
    const next = mutate(current);
    const normalized: TagRegistryFile = {
      version: TAG_REGISTRY_VERSION,
      tags: next.tags,
    };
    // Skip the write (and the watcher echo / auto-commit it causes) when the
    // mutation changed nothing.
    if (JSON.stringify(normalized) === JSON.stringify(current)) {
      return current;
    }
    await writeTagRegistry(root, normalized);
    return normalized;
  });
}

/**
 * Register tags by id. Existing entries keep their name, colour and position;
 * new ids are appended in the order given. Used by create/assign so a tag
 * keeps its presentation metadata while it is attached to at least one note.
 */
export function registerTags(
  root: string,
  entries: readonly { id: string; name: string }[],
): Promise<TagRegistryFile> {
  return updateTagRegistry(root, (registry) => {
    const tags = [...registry.tags];
    const known = new Set(tags.map((tag) => tag.id));
    for (const entry of entries) {
      if (known.has(entry.id)) continue;
      known.add(entry.id);
      tags.push({ id: entry.id, name: entry.name, color: null });
    }
    return { version: TAG_REGISTRY_VERSION, tags };
  });
}

/**
 * Move the metadata of `oldId` to `newId`. When the target entry already
 * exists (rename-to-merge) the survivor keeps its colour and position and the
 * old entry is dropped.
 */
export function renameTagInRegistry(
  root: string,
  oldId: string,
  newId: string,
  newName: string,
): Promise<TagRegistryFile> {
  return updateTagRegistry(root, (registry) => {
    const tags = [...registry.tags];
    const oldIndex = tags.findIndex((tag) => tag.id === oldId);
    const targetExists = tags.some((tag) => tag.id === newId);

    if (oldId === newId) {
      if (oldIndex === -1) {
        tags.push({ id: newId, name: newName, color: null });
      } else {
        tags[oldIndex] = { ...tags[oldIndex], name: newName };
      }
      return { version: TAG_REGISTRY_VERSION, tags };
    }

    if (targetExists) {
      if (oldIndex !== -1) tags.splice(oldIndex, 1);
      return { version: TAG_REGISTRY_VERSION, tags };
    }

    if (oldIndex === -1) {
      tags.push({ id: newId, name: newName, color: null });
    } else {
      tags[oldIndex] = {
        id: newId,
        name: newName,
        color: tags[oldIndex].color,
      };
    }
    return { version: TAG_REGISTRY_VERSION, tags };
  });
}

/** Remove a tag's registry entry (used by explicit delete and pruning). */
export function removeTagFromRegistry(
  root: string,
  id: string,
): Promise<TagRegistryFile> {
  return updateTagRegistry(root, (registry) => ({
    version: TAG_REGISTRY_VERSION,
    tags: registry.tags.filter((tag) => tag.id !== id),
  }));
}

/** Drop registry entries whose ids are no longer carried by any note. */
export function pruneTagRegistry(
  root: string,
  keepIds: Iterable<string>,
): Promise<TagRegistryFile> {
  const keep = new Set(keepIds);
  return updateTagRegistry(root, (registry) => ({
    version: TAG_REGISTRY_VERSION,
    tags: registry.tags.filter((tag) => keep.has(tag.id)),
  }));
}

/**
 * Set (or clear) a tag colour. A tag that is not registered yet is appended
 * with the caller-supplied display name.
 */
export function setTagColorInRegistry(
  root: string,
  id: string,
  name: string,
  color: TagColor | null,
): Promise<TagRegistryFile> {
  return updateTagRegistry(root, (registry) => {
    const tags = [...registry.tags];
    const index = tags.findIndex((tag) => tag.id === id);
    if (index === -1) {
      tags.push({ id, name, color });
    } else {
      tags[index] = { ...tags[index], color };
    }
    return { version: TAG_REGISTRY_VERSION, tags };
  });
}

/**
 * Rewrite the manual order to `ordered`. Entries for tags missing from the
 * input are kept at the end so a stale UI cannot silently drop registry rows.
 */
export function reorderTagRegistry(
  root: string,
  ordered: readonly { id: string; name: string }[],
): Promise<TagRegistryFile> {
  return updateTagRegistry(root, (registry) => {
    const byId = new Map(registry.tags.map((tag) => [tag.id, tag]));
    const seen = new Set<string>();
    const tags: TagRegistryEntry[] = [];
    for (const entry of ordered) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      const existing = byId.get(entry.id);
      tags.push(existing ?? { id: entry.id, name: entry.name, color: null });
    }
    for (const entry of registry.tags) {
      if (!seen.has(entry.id)) tags.push(entry);
    }
    return { version: TAG_REGISTRY_VERSION, tags };
  });
}

function compareTagNames(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
}

/**
 * Merge DB tags (with counts) and registry entries into the sidebar model.
 * Registry order is preserved; DB-only tags follow sorted by name. Registry
 * entries with no matching DB row are unused and omitted.
 */
export function mergeTagSummaries(
  dbTags: readonly TagWithCounts[],
  registry: TagRegistryFile,
): TagSummary[] {
  const dbById = new Map(dbTags.map((tag) => [tag.id, tag]));
  const seen = new Set<string>();
  const result: TagSummary[] = [];

  for (const entry of registry.tags) {
    const dbTag = dbById.get(entry.id);
    if (dbTag === undefined) continue;
    seen.add(entry.id);
    result.push({
      id: entry.id,
      name: dbTag.name,
      createdAt: dbTag.createdAt,
      updatedAt: dbTag.updatedAt,
      noteCount: dbTag.noteCount,
      lastUsedAt: dbTag.lastUsedAt,
      color: entry.color,
      order: result.length,
    });
  }

  const rest = dbTags.filter((tag) => !seen.has(tag.id)).sort(compareTagNames);
  for (const dbTag of rest) {
    result.push({
      id: dbTag.id,
      name: dbTag.name,
      createdAt: dbTag.createdAt,
      updatedAt: dbTag.updatedAt,
      noteCount: dbTag.noteCount,
      lastUsedAt: dbTag.lastUsedAt,
      color: null,
      order: result.length,
    });
  }

  return result;
}

/** `tags:list` without a configured vault: DB tags only, no metadata. */
export function summarizeDbTags(
  dbTags: readonly TagWithCounts[],
): TagSummary[] {
  return mergeTagSummaries(dbTags, emptyTagRegistry());
}

/** Read the registry for `root` and merge it with the indexed DB tags. */
export async function listTagSummaries(
  db: DatabaseSync,
  root: string,
): Promise<TagSummary[]> {
  const [dbTags, registry] = await Promise.all([
    Promise.resolve(listTagsWithCounts(db)),
    readTagRegistry(root),
  ]);
  return mergeTagSummaries(dbTags, registry);
}
