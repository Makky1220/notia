/**
 * Pure tag-sidebar helpers. Kept out of `App.tsx` and `TagList` so the
 * filtering/sorting/combination rules can be unit-tested without React or IPC.
 */

import type { NoteMeta, SearchResult } from '#preload/index.d';
import type { TagSummary } from '#shared/tag-meta';

export type TagSortMode = 'manual' | 'name' | 'notes' | 'recent';

export const TAG_SORT_MODES: readonly {
  key: TagSortMode;
  label: string;
}[] = [
  { key: 'manual', label: 'Manual' },
  { key: 'name', label: 'Name' },
  { key: 'notes', label: 'Notes' },
  { key: 'recent', label: 'Recent' },
];

export interface TagViewNote extends NoteMeta {
  /** Search snippet when the tag list is combined with a note search. */
  snippet?: string;
}

function compareNames(a: TagSummary, b: TagSummary): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
}

/**
 * Filter the sidebar list by name. Selected tags are always kept visible so a
 * narrow query can never hide an active filter.
 */
export function filterTags(
  tags: readonly TagSummary[],
  query: string,
  selectedIds: readonly string[],
): TagSummary[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [...tags];
  const selected = new Set(selectedIds);
  return tags.filter(
    (tag) => selected.has(tag.id) || tag.name.toLowerCase().includes(needle),
  );
}

/** Stable ordering for each selector mode; manual uses the registry order. */
export function sortTags(
  tags: readonly TagSummary[],
  mode: TagSortMode,
): TagSummary[] {
  const copy = [...tags];
  switch (mode) {
    case 'manual':
      return copy.sort((a, b) => a.order - b.order || compareNames(a, b));
    case 'name':
      return copy.sort(compareNames);
    case 'notes':
      return copy.sort(
        (a, b) => b.noteCount - a.noteCount || compareNames(a, b),
      );
    case 'recent':
      return copy.sort(
        (a, b) =>
          (b.lastUsedAt ?? -1) - (a.lastUsedAt ?? -1) || compareNames(a, b),
      );
  }
}

/**
 * Combine a tag (or untagged) note list with the current search results by id.
 * The search snippet is carried over when present.
 */
export function intersectTagNotes(
  notes: readonly NoteMeta[],
  searchResults: readonly SearchResult[],
): TagViewNote[] {
  const byId = new Map(searchResults.map((result) => [result.id, result]));
  return notes.flatMap((note) => {
    const hit = byId.get(note.id);
    return hit ? [{ ...note, snippet: hit.snippet }] : [];
  });
}

/** Move `draggedId` to the position of `targetId` (drag-and-drop reorder). */
export function reorderTagIds(
  ids: readonly string[],
  draggedId: string,
  targetId: string,
): string[] {
  const from = ids.indexOf(draggedId);
  const to = ids.indexOf(targetId);
  if (from === -1 || to === -1 || from === to) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
