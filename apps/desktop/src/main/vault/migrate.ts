/**
 * One-time export of the legacy SQLite store into a markdown vault.
 *
 * The app used to treat `notes.db` as the source of truth. After switching to
 * a file vault, existing rows must be written out as `.md` files with
 * frontmatter exactly once. This module reads the DB directly — it deliberately
 * does not import `repositories.ts`, which changes in a later milestone — and
 * writes through `vault-store`.
 *
 * Pinned semantics:
 *
 * - Idempotent without a flag: the vault is scanned first and every note whose
 *   frontmatter `id` already exists is skipped, so a second run writes nothing
 *   and reports each note as skipped.
 * - Trashed notes (`deleted_at` set) are exported with a `deleted` marker;
 *   purged notes (`purged_at` set) are never resurrected.
 * - Folders are mirrored as directories by walking each note's `folder_id`
 *   ancestry (cycles and missing parents end the walk); every segment is run
 *   through `sanitizeFileName`.
 * - A note that fails to write is reported in `errors` (prefixed with its
 *   title and id) and never aborts the remaining notes, so the run only
 *   rejects on a truly fatal error such as an unreadable vault root.
 */

import type { DatabaseSync } from 'node:sqlite';

import type { FrontmatterData } from './frontmatter';
import {
  readVaultFile,
  sanitizeFileName,
  scanVault,
  uniqueRelPath,
  writeVaultFile,
} from './vault-store';

export interface VaultMigrationSummary {
  /** `.md` files written. */
  exported: number;
  /** Notes already present in the vault (by id) or otherwise left alone. */
  skipped: number;
  /** Per-note failure messages; a failing note never aborts the whole run. */
  errors: string[];
}

interface NoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
}

/**
 * Export existing DB rows into `vaultRoot` as `.md` files. Idempotent: notes
 * whose frontmatter `id` already exists in the vault are skipped.
 */
export async function migrateDatabaseToVault(
  db: DatabaseSync,
  vaultRoot: string,
): Promise<VaultMigrationSummary> {
  const summary: VaultMigrationSummary = {
    exported: 0,
    skipped: 0,
    errors: [],
  };

  // A fatal failure here (e.g. an unreadable vault root) is allowed to reject.
  const existingPaths = await scanVault(vaultRoot);
  const existingIds = await collectVaultIds(vaultRoot, existingPaths);

  const folders = loadFolders(db);
  const tagsByNote = loadNoteTags(db);
  const notes = loadNotes(db);

  // Seed the collision set with files already on disk so an unparseable vault
  // file is never overwritten by an unrelated note.
  const taken = new Set(existingPaths.map((relPath) => relPath.toLowerCase()));

  for (const note of notes) {
    if (existingIds.has(note.id)) {
      summary.skipped += 1;
      continue;
    }
    try {
      const dirRel = folderRelPath(folders, note.folder_id);
      const relPath = uniqueRelPath(dirRel, note.title, taken);
      await writeVaultFile(
        vaultRoot,
        relPath,
        buildFrontmatter(note, tagsByNote.get(note.id) ?? []),
        note.content,
      );
      taken.add(relPath.toLowerCase());
      summary.exported += 1;
    } catch (error) {
      summary.errors.push(`${note.title} (${note.id}): ${errorMessage(error)}`);
    }
  }

  return summary;
}

/** Ids of every parseable `.md` file already under the vault root. */
async function collectVaultIds(
  vaultRoot: string,
  relPaths: string[],
): Promise<Set<string>> {
  const ids = new Set<string>();
  for (const relPath of relPaths) {
    const read = await readVaultFile(vaultRoot, relPath);
    if (read.ok && typeof read.data.id === 'string' && read.data.id !== '') {
      ids.add(read.data.id);
    }
  }
  return ids;
}

/** All notes, including trashed ones but excluding purged ones. */
function loadNotes(db: DatabaseSync): NoteRow[] {
  return db
    .prepare(
      `SELECT id, folder_id, title, content, created_at, updated_at, deleted_at
       FROM notes
       WHERE purged_at IS NULL
       ORDER BY title COLLATE NOCASE, id`,
    )
    .all() as unknown as NoteRow[];
}

function loadFolders(db: DatabaseSync): Map<string, FolderRow> {
  const rows = db
    .prepare('SELECT id, name, parent_id FROM folders')
    .all() as unknown as FolderRow[];
  return new Map(rows.map((row) => [row.id, row]));
}

/** Active tag names per note, ordered case-insensitively and deduplicated. */
function loadNoteTags(db: DatabaseSync): Map<string, string[]> {
  const rows = db
    .prepare(
      `SELECT nt.note_id AS note_id, t.name AS name
       FROM note_tags nt
       JOIN tags t ON t.id = nt.tag_id
       WHERE nt.deleted_at IS NULL AND t.deleted_at IS NULL
       ORDER BY nt.note_id, t.name COLLATE NOCASE`,
    )
    .all() as unknown as { note_id: string; name: string }[];

  const byNote = new Map<string, string[]>();
  for (const row of rows) {
    const names = byNote.get(row.note_id);
    if (names === undefined) {
      byNote.set(row.note_id, [row.name]);
      continue;
    }
    if (!names.some((name) => name.toLowerCase() === row.name.toLowerCase())) {
      names.push(row.name);
    }
  }
  return byNote;
}

/**
 * Vault-relative POSIX directory for a folder id by walking its ancestry to the
 * root. A cycle, a missing parent, or a null id ends the walk; each segment is
 * sanitized so directory names can never introduce path separators.
 */
function folderRelPath(
  folders: Map<string, FolderRow>,
  folderId: string | null,
): string {
  if (folderId === null || folderId === '') return '';

  const segments: string[] = [];
  const visited = new Set<string>();
  let cursor = folders.get(folderId);
  while (cursor !== undefined) {
    if (visited.has(cursor.id)) break;
    visited.add(cursor.id);
    segments.unshift(sanitizeFileName(cursor.name));
    cursor =
      cursor.parent_id === null ? undefined : folders.get(cursor.parent_id);
  }
  return segments.join('/');
}

/** Frontmatter for one note: `tags`/`deleted` are omitted when empty. */
function buildFrontmatter(note: NoteRow, tags: string[]): FrontmatterData {
  const data: FrontmatterData = { id: note.id };
  if (tags.length > 0) data.tags = tags;
  data.created = note.created_at;
  data.updated = note.updated_at;
  if (note.deleted_at !== null) data.deleted = note.deleted_at;
  return data;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
