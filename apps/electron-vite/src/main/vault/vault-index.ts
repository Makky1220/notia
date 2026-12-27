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
 * - A directory is a folder when it holds at least one non-trashed note
 *   (`deleted_at IS NULL`) or a `.gitkeep` marker; all of its ancestors are
 *   folders too, and the vault root itself has no row. A directory whose notes
 *   are all trashed and which has no `.gitkeep` yields no folder row, so a
 *   deleted folder stays hidden until the user re-creates it.
 * - Tags are deduplicated case-insensitively as `tag:<lowercased name>` while
 *   the first-seen spelling is kept as `tags.name`. The tag registry
 *   (`.notia/tags.json`) is intentionally NOT pruned here: an external edit
 *   or git checkout can temporarily hide a tag, and its colour / manual order
 *   must survive so it is restored when the tag comes back.
 * - Running twice over an unchanged vault yields the same counts and no
 *   duplicate rows.
 */

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import {
  EXCLUDED_DIRS,
  readVaultFile,
  scanVault,
  titleFromFileName,
  writeVaultFile,
} from './vault-store';
import { enqueueVaultMutation } from './vault-mutation-queue';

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

/** A parsed `.md` file ready to be inserted into the index. */
interface ScannedNote {
  id: string;
  folderId: string | null;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  relPath: string;
  tags: string[];
}

const TAG_PREFIX = 'tag:';

/**
 * Full rescan of `vaultRoot` into the derived SQLite tables. All writes run
 * in one transaction; any failure rolls back and rethrows.
 */
export function rebuildVaultIndex(
  db: DatabaseSync,
  vaultRoot: string,
): Promise<VaultIndexSummary> {
  return enqueueVaultMutation(vaultRoot, () =>
    rebuildVaultIndexNow(db, vaultRoot),
  );
}

async function rebuildVaultIndexNow(
  db: DatabaseSync,
  vaultRoot: string,
): Promise<VaultIndexSummary> {
  const relPaths = await scanVault(vaultRoot);
  const skipped: VaultIndexSummary['skipped'] = [];
  const backfilledIds: string[] = [];
  const seenIds = new Set<string>();
  const scanned: ScannedNote[] = [];

  for (const relPath of relPaths) {
    const read = await readVaultFile(vaultRoot, relPath);
    if (!read.ok) {
      skipped.push({ relPath, reason: read.reason });
      continue;
    }

    let id = typeof read.data.id === 'string' ? read.data.id : '';
    if (id === '') {
      id = randomUUID();
      await writeVaultFile(vaultRoot, relPath, { ...read.data, id }, read.body);
      backfilledIds.push(relPath);
    } else if (seenIds.has(id)) {
      skipped.push({ relPath, reason: `duplicate note id: ${id}` });
      continue;
    }
    seenIds.add(id);

    // A missing timestamp falls back to the file mtime captured before the
    // read (never after a possible backfill write).
    const fallback = Math.floor(read.mtimeMs);
    const folderPath = path.posix.dirname(relPath);
    scanned.push({
      id,
      folderId: folderPath === '.' ? null : folderPath,
      title: titleFromFileName(path.posix.basename(relPath)),
      content: read.body,
      createdAt:
        typeof read.data.created === 'number' ? read.data.created : fallback,
      updatedAt:
        typeof read.data.updated === 'number' ? read.data.updated : fallback,
      deletedAt:
        typeof read.data.deleted === 'number' ? read.data.deleted : null,
      relPath,
      tags: collectTagNames(read.data.tags),
    });
  }

  // A folder is any directory with a live note or a `.gitkeep` marker (plus
  // its ancestors); trashed notes alone never create a folder row.
  const noteDirs = scanned
    .filter((note) => note.deletedAt === null)
    .map((note) => path.posix.dirname(note.relPath));
  const gitkeepDirs = await collectGitkeepDirs(vaultRoot);

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM note_tags');
    db.exec('DELETE FROM tags');
    db.exec('DELETE FROM notes');
    db.exec('DELETE FROM folders');

    const folders = await insertFolders(db, vaultRoot, noteDirs, gitkeepDirs);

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

    let notes = 0;
    let tags = 0;
    let noteTags = 0;

    for (const note of scanned) {
      insertNote.run(
        note.id,
        note.folderId,
        note.title,
        note.content,
        note.createdAt,
        note.updatedAt,
        note.deletedAt,
        note.relPath,
      );
      notes += 1;

      for (const name of note.tags) {
        const tagId = `${TAG_PREFIX}${name.toLowerCase()}`;
        tags += Number(
          insertTag.run(tagId, name, note.updatedAt, note.updatedAt).changes,
        );
        noteTags += Number(
          insertNoteTag.run(
            `${note.id}:${tagId}`,
            note.id,
            tagId,
            note.updatedAt,
            note.updatedAt,
          ).changes,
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

/** Trimmed, non-empty tag names from a frontmatter `tags` value. */
function collectTagNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const name = value.trim();
    if (name !== '') names.push(name);
  }
  return names;
}

/**
 * Insert a row for every folder directory — each directory that holds a
 * non-trashed note or a `.gitkeep` — and all of its ancestors. `folders.id` is
 * the directory's vault-root-relative POSIX path; `name` is its basename and
 * `parent_id` the parent path (`null` for a top-level directory).
 */
async function insertFolders(
  db: DatabaseSync,
  vaultRoot: string,
  noteDirs: Iterable<string>,
  gitkeepDirs: Iterable<string>,
): Promise<number> {
  const insert = db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, NULL)`,
  );

  let count = 0;
  for (const dir of collectFolderPaths(noteDirs, gitkeepDirs)) {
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

/**
 * Distinct directory paths that are folders: every directory holding a live
 * note or a `.gitkeep`, plus all of their ancestors. Sorted so parents precede
 * children.
 */
function collectFolderPaths(
  noteDirs: Iterable<string>,
  gitkeepDirs: Iterable<string>,
): string[] {
  const dirs = new Set<string>();
  const addWithAncestors = (start: string): void => {
    let dir = start;
    while (dir !== '.' && dir !== '' && dir !== '/') {
      // Ancestors of an already-seen directory were added with it.
      if (dirs.has(dir)) break;
      dirs.add(dir);
      const parent = path.posix.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  };
  for (const dir of noteDirs) addWithAncestors(dir);
  for (const dir of gitkeepDirs) addWithAncestors(dir);
  return [...dirs].sort();
}

/**
 * Vault-relative directories that directly contain a `.gitkeep` marker. The
 * walk mirrors `scanVault` (excluded dirs and dot-directories are skipped) but
 * looks for the marker instead of `.md` notes.
 */
async function collectGitkeepDirs(vaultRoot: string): Promise<string[]> {
  const rootAbs = path.resolve(vaultRoot);
  const found: string[] = [];
  await walkGitkeep(rootAbs, rootAbs, found);
  return found;
}

async function walkGitkeep(
  rootAbs: string,
  dir: string,
  out: string[],
): Promise<void> {
  const entries = await fs
    .readdir(dir, { withFileTypes: true })
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
  if (entries === null) return;

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      await walkGitkeep(rootAbs, path.join(dir, entry.name), out);
    } else if (entry.isFile() && entry.name === '.gitkeep') {
      const rel = path.relative(rootAbs, dir).split(path.sep).join('/');
      if (rel !== '') out.push(rel);
    }
  }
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
