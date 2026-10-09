/**
 * Derived SQLite search index rebuilt from a markdown vault.
 *
 * The `.md` files under the vault root are the source of truth; this module
 * only builds the cache. `rebuildVaultIndex` performs a full scan and
 * repopulates `folders` / `notes` / `tags` / `note_tags` inside a single
 * transaction. `note_fts` (FTS5, external-content on `notes`) is kept in sync
 * by the existing `notes_ai` / `notes_ad` / `notes_au` triggers, so this
 * module never writes to it directly.
 *
 * Pinned semantics:
 *
 * - Every scanned `.md` file is one note: title = filename stem, folder =
 *   containing directory (vault-root-relative POSIX path, `null` at root).
 * - A note without a non-empty frontmatter `id` gets a generated UUID written
 *   back once (its relative path is reported in `backfilledIds`). A file whose
 *   frontmatter cannot be parsed is skipped and never repaired.
 * - Folder rows exist for every directory that contains a note at any depth,
 *   plus all of its ancestors; the vault root itself has no row.
 * - Tags are deduplicated case-insensitively as `tag:<lowercased name>` while
 *   the first-seen spelling is kept as `tags.name`.
 * - Running twice over an unchanged vault yields the same counts and no
 *   duplicate rows.
 */

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import {
  readVaultFile,
  scanVault,
  titleFromFileName,
  writeVaultFile,
} from './vault-store';

export interface VaultIndexSummary {
  /** Indexed note rows, including trashed ones (`deleted_at != null`). */
  notes: number;
  folders: number;
  tags: number;
  noteTags: number;
  /** Files left untouched because they could not be read as notes. */
  skipped: { relPath: string; reason: string }[];
  /** Relative paths whose frontmatter received a generated id. */
  backfilledIds: string[];
}

const TAG_PREFIX = 'tag:';

/**
 * Full rescan of `vaultRoot` into the derived SQLite tables. All writes run
 * in one transaction; any failure rolls back and rethrows.
 */
export async function rebuildVaultIndex(
  db: DatabaseSync,
  vaultRoot: string,
): Promise<VaultIndexSummary> {
  const relPaths = await scanVault(vaultRoot);
  const skipped: VaultIndexSummary['skipped'] = [];
  const backfilledIds: string[] = [];

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM note_tags');
    db.exec('DELETE FROM tags');
    db.exec('DELETE FROM notes');
    db.exec('DELETE FROM folders');

    const folders = await insertFolders(db, vaultRoot, relPaths);

    const insertNote = db.prepare(
      `INSERT INTO notes
         (id, folder_id, title, content, created_at, updated_at, deleted_at, rel_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertTag = db.prepare(
      `INSERT OR IGNORE INTO tags (id, name, created_at, updated_at)
       VALUES (?, ?, ?, ?)`,
    );
    const insertNoteTag = db.prepare(
      `INSERT OR IGNORE INTO note_tags
         (id, note_id, tag_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    );

    const seenIds = new Set<string>();
    let notes = 0;
    let tags = 0;
    let noteTags = 0;

    for (const relPath of relPaths) {
      const read = await readVaultFile(vaultRoot, relPath);
      if (!read.ok) {
        skipped.push({ relPath, reason: read.reason });
        continue;
      }

      let id = typeof read.data.id === 'string' ? read.data.id : '';
      if (id === '') {
        id = randomUUID();
        await writeVaultFile(
          vaultRoot,
          relPath,
          { ...read.data, id },
          read.body,
        );
        backfilledIds.push(relPath);
      } else if (seenIds.has(id)) {
        skipped.push({ relPath, reason: `duplicate note id: ${id}` });
        continue;
      }
      seenIds.add(id);

      // A missing timestamp falls back to the file mtime captured before the
      // read (never after a possible backfill write).
      const fallback = Math.floor(read.mtimeMs);
      const createdAt =
        typeof read.data.created === 'number' ? read.data.created : fallback;
      const updatedAt =
        typeof read.data.updated === 'number' ? read.data.updated : fallback;
      const deletedAt =
        typeof read.data.deleted === 'number' ? read.data.deleted : null;
      const folderPath = path.posix.dirname(relPath);
      const folderId = folderPath === '.' ? null : folderPath;
      const title = titleFromFileName(path.posix.basename(relPath));

      insertNote.run(
        id,
        folderId,
        title,
        read.body,
        createdAt,
        updatedAt,
        deletedAt,
        relPath,
      );
      notes += 1;

      if (!Array.isArray(read.data.tags)) continue;
      for (const rawTag of read.data.tags) {
        if (typeof rawTag !== 'string') continue;
        const name = rawTag.trim();
        if (name === '') continue;
        const tagId = `${TAG_PREFIX}${name.toLowerCase()}`;
        tags += Number(
          insertTag.run(tagId, name, updatedAt, updatedAt).changes,
        );
        noteTags += Number(
          insertNoteTag.run(`${id}:${tagId}`, id, tagId, updatedAt, updatedAt)
            .changes,
        );
      }
    }

    db.exec('COMMIT');
    return { notes, folders, tags, noteTags, skipped, backfilledIds };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/**
 * Insert a row for every directory that holds a note (at any depth) and all of
 * its ancestors. `folders.id` is the directory's vault-root-relative POSIX
 * path; `name` is its basename and `parent_id` the parent path (`null` for a
 * top-level directory).
 */
async function insertFolders(
  db: DatabaseSync,
  vaultRoot: string,
  relPaths: string[],
): Promise<number> {
  const insert = db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, NULL)`,
  );

  let count = 0;
  for (const dir of collectFolderPaths(relPaths)) {
    const mtimeMs = await directoryMtime(vaultRoot, dir);
    const parent = path.posix.dirname(dir);
    insert.run(
      dir,
      path.posix.basename(dir),
      parent === '.' ? null : parent,
      mtimeMs,
      mtimeMs,
    );
    count += 1;
  }
  return count;
}

/** Distinct directory paths that contain a note, sorted with parents first. */
function collectFolderPaths(relPaths: string[]): string[] {
  const dirs = new Set<string>();
  for (const relPath of relPaths) {
    let dir = path.posix.dirname(relPath);
    while (dir !== '.' && dir !== '' && dir !== '/') {
      // Ancestors of an already-seen directory were added with it.
      if (dirs.has(dir)) break;
      dirs.add(dir);
      const parent = path.posix.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return [...dirs].sort();
}

/** Directory mtime in epoch ms; `Date.now()` when the stat fails. */
async function directoryMtime(vaultRoot: string, dir: string): Promise<number> {
  try {
    const stats = await fs.stat(path.join(vaultRoot, dir));
    return stats.mtimeMs;
  } catch {
    return Date.now();
  }
}
