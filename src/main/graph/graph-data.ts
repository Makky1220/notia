/**
 * Pure graph construction for the note graph.
 *
 * `buildGraph` turns notes (including their markdown content) into one node per
 * note and one unique edge per wikilink pair. It depends only on its input and
 * `extractWikilinks`, never on the filesystem or database, which keeps it easy
 * to unit test and safe to reuse from the `graph:get` IPC handler.
 */

import { extractWikilinks } from './wikilink';

export interface GraphSourceNote {
  id: string;
  title: string;
  folderId: string | null;
  updatedAt: number;
  relPath: string | null;
  content: string;
}

export interface GraphNode {
  id: string;
  title: string;
  folderId: string | null;
  updatedAt: number;
  degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Drop a single trailing `.md` (any case) so links match however they are written. */
function stripMarkdownExtension(value: string): string {
  return value.toLowerCase().endsWith('.md') ? value.slice(0, -3) : value;
}

/** Case-folded comparison key shared by both resolution rules. */
function normalize(value: string): string {
  return stripMarkdownExtension(value).toLowerCase();
}

/**
 * Deterministic candidate order: `relPath` ascending (`null` sorts as `''`)
 * first, then `id` ascending. Plain code-unit comparison keeps the result
 * independent of locale.
 */
function compareCandidates(a: GraphSourceNote, b: GraphSourceNote): number {
  const pathA = a.relPath ?? '';
  const pathB = b.relPath ?? '';
  if (pathA !== pathB) return pathA < pathB ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

function pickTop(candidates: GraphSourceNote[]): GraphSourceNote {
  let best = candidates[0];
  for (let i = 1; i < candidates.length; i += 1) {
    if (compareCandidates(candidates[i], best) < 0) best = candidates[i];
  }
  return best;
}

export function buildGraph(notes: GraphSourceNote[]): GraphData {
  const nodes: GraphNode[] = notes.map((note) => ({
    id: note.id,
    title: note.title,
    folderId: note.folderId,
    updatedAt: note.updatedAt,
    degree: 0,
  }));

  // Index the notes for rule 1 (relative path) and rule 2 (title). Notes
  // without a `relPath` never participate in rule 1.
  const byPath = new Map<string, GraphSourceNote[]>();
  const byTitle = new Map<string, GraphSourceNote[]>();

  for (const note of notes) {
    if (note.relPath !== null) {
      push(byPath, normalize(note.relPath), note);
    }
    push(byTitle, normalize(note.title), note);
  }

  const resolve = (target: string): GraphSourceNote | undefined => {
    const key = normalize(target);

    const pathCandidates = byPath.get(key);
    if (pathCandidates && pathCandidates.length > 0)
      return pickTop(pathCandidates);

    const titleCandidates = byTitle.get(key);
    if (titleCandidates && titleCandidates.length > 0) {
      return pickTop(titleCandidates);
    }

    return undefined;
  };

  // Emit edges in a deterministic order: notes in input order, links in
  // document order, first time an unordered pair is seen. Unresolved and self
  // links are dropped (no ghost nodes).
  const edges: GraphEdge[] = [];
  const seenPairs = new Set<string>();

  for (const note of notes) {
    for (const link of extractWikilinks(note.content)) {
      const resolved = resolve(link.target);
      if (!resolved || resolved.id === note.id) continue;

      const pair =
        note.id < resolved.id
          ? `${note.id}\u0000${resolved.id}`
          : `${resolved.id}\u0000${note.id}`;
      if (seenPairs.has(pair)) continue;

      seenPairs.add(pair);
      edges.push({ source: note.id, target: resolved.id });
    }
  }

  // Degree counts incident unique edges.
  const degreeById = new Map<string, number>();
  for (const edge of edges) {
    degreeById.set(edge.source, (degreeById.get(edge.source) ?? 0) + 1);
    degreeById.set(edge.target, (degreeById.get(edge.target) ?? 0) + 1);
  }
  for (const node of nodes) {
    node.degree = degreeById.get(node.id) ?? 0;
  }

  return { nodes, edges };
}

function push(
  map: Map<string, GraphSourceNote[]>,
  key: string,
  note: GraphSourceNote,
): void {
  const bucket = map.get(key);
  if (bucket) bucket.push(note);
  else map.set(key, [note]);
}
