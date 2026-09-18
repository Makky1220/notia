import { dirname, relative, sep } from 'path';
import type { NoteSearchResult, TreeNode } from '../preload/index.d';

export const MAX_SEARCH_RESULTS = 200;

export function flattenNoteFiles(nodes: TreeNode[]): TreeNode[] {
  const files: TreeNode[] = [];
  for (const node of nodes) {
    if (node.type === 'folder') {
      if (node.children) files.push(...flattenNoteFiles(node.children));
    } else {
      files.push(node);
    }
  }
  return files;
}

export function matchesNoteQuery(name: string, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return false;
  return name.toLowerCase().includes(normalized);
}

function toPosix(value: string): string {
  return value.split(sep).join('/');
}

export function toSearchResults(
  files: TreeNode[],
  vaultPath: string,
  query: string,
  limit = MAX_SEARCH_RESULTS,
): NoteSearchResult[] {
  const normalized = query.trim();
  if (!normalized) return [];

  return files
    .filter((file) => matchesNoteQuery(file.name, normalized))
    .sort((a, b) => a.path.localeCompare(b.path))
    .slice(0, limit)
    .map((file) => {
      const relFolder = toPosix(relative(vaultPath, dirname(file.path)));
      return {
        name: file.name,
        path: file.path,
        folder: relFolder === '.' ? '' : relFolder,
      };
    });
}

export function searchNoteFiles(
  nodes: TreeNode[],
  vaultPath: string,
  query: string,
  limit = MAX_SEARCH_RESULTS,
): NoteSearchResult[] {
  return toSearchResults(flattenNoteFiles(nodes), vaultPath, query, limit);
}
