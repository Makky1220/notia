/**
 * File-backed note mutations for the vault model.
 *
 * The `.md` file under the vault root is the source of truth; the SQLite
 * `notes` row is a derived search index. Every mutator here writes the file
 * first (through `vault-store`) and only then updates the index row directly,
 * so the two never diverge on the "file wins" side. There is no outbox and no
 * sync call — `note_fts` is kept current by the existing `notes_*` triggers.
 *
 * Pinned semantics:
 *
 * - `createNote`: new UUID; title verbatim; `folderId ?? null`; body
 *   `content ?? ''`; frontmatter `{ id, created, updated }` (no `deleted`).
 *   The path is `<folderId ?? ''>/<uniqueRelPath(...)>` against the index's
 *   existing `rel_path` set.
 * - `saveNoteContent`: re-reads the file and rewrites the SAME frontmatter
 *   (tags and unknown keys survive) with `updated: now`; a missing row or an
 *   unreadable/malformed file returns `null` without clobbering anything.
 * - `renameNote`: moves the file inside the same directory and updates
 *   `title` / `rel_path` / `updated_at`. Title stays the filename, so it is
 *   never written into the frontmatter.
 * - `deleteNote`: soft-delete via frontmatter `deleted` + `updated`; the file
 *   stays on disk. `restoreNote` strips the marker again.
 * - `purgeNote`: deletes the file and the `notes` / `note_tags` rows for good
 *   (no `purged_at` tombstone — the file is gone).
 * - All paths go through the `resolveWithinVault` gate inside `vault-store`.
 *
 * These functions are async because the mandated `vault-store` file helpers
 * (`writeVaultFile` / `moveVaultFile` / `deleteVaultFile` / `readVaultFile`)
 * are async; callers (IPC handlers) already run in an async context.
 */

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import type { Folder, Note } from '../db/repositories';
import { DEFAULT_TRASH_RETENTION_DAYS } from '../db/settings-model';
import type { FrontmatterData } from './frontmatter';
import {
  deleteVaultFile,
  moveVaultFile,
  readVaultFile,
  resolveWithinVault,
  sanitizeFileName,
  uniqueRelPath,
  writeVaultFile,
} from './vault-store';

interface NoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  rel_path: string | null;
}

const NOTE_COLUMNS =
  'id, folder_id, title, content, created_at, updated_at, deleted_at, rel_path';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const now = (): number => Date.now();
const newId = (): string => randomUUID();

function findLiveRow(db: DatabaseSync, id: string): NoteRow | null {
  const row = db
    .prepare(
      `SELECT ${NOTE_COLUMNS} FROM notes WHERE id = ? AND deleted_at IS NULL`,
    )
    .get(id) as unknown as NoteRow | undefined;
  return row ?? null;
}

function findTrashedRow(db: DatabaseSync, id: string): NoteRow | null {
  const row = db
    .prepare(
      `SELECT ${NOTE_COLUMNS} FROM notes WHERE id = ? AND deleted_at IS NOT NULL`,
    )
    .get(id) as unknown as NoteRow | undefined;
  return row ?? null;
}

/** Vault-relative paths already claimed by an indexed note. */
function collectRelPaths(db: DatabaseSync): string[] {
  const rows = db
    .prepare('SELECT rel_path FROM notes WHERE rel_path IS NOT NULL')
    .all() as unknown as { rel_path: string }[];
  return rows.map((row) => row.rel_path);
}

/**
 * Create a note file plus its index row. The title becomes the filename and
 * `folderId` (a vault-relative POSIX directory, or `null` at the root) becomes
 * the parent directory; a colliding name gets a ` (2)`, ` (3)`, … suffix.
 */
export async function createNote(
  db: DatabaseSync,
  root: string,
  input: { title: string; folderId?: string | null; content?: string },
): Promise<Note> {
  const id = newId();
  const timestamp = now();
  const folderId = input.folderId ?? null;
  const body = input.content ?? '';
  const relPath = uniqueRelPath(
    folderId ?? '',
    input.title,
    collectRelPaths(db),
  );

  await writeVaultFile(
    root,
    relPath,
    { id, created: timestamp, updated: timestamp },
    body,
  );
  db.prepare(
    `INSERT INTO notes
       (id, folder_id, title, content, created_at, updated_at, rel_path)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, folderId, input.title, body, timestamp, timestamp, relPath);

  return {
    id,
    folderId,
    title: input.title,
    content: body,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * Save a note body: rewrite the file preserving its frontmatter (only
 * `updated` moves) and update the index `content` / `updated_at`. Returns
 * `null` for a missing/trashed row or an unreadable/malformed file.
 */
export async function saveNoteContent(
  db: DatabaseSync,
  root: string,
  id: string,
  content: string,
): Promise<Note | null> {
  const row = findLiveRow(db, id);
  if (row === null || row.rel_path === null) return null;

  const read = await readVaultFile(root, row.rel_path);
  if (!read.ok) return null;

  const timestamp = now();
  const data: FrontmatterData = { ...read.data, updated: timestamp };
  await writeVaultFile(root, row.rel_path, data, content);

  db.prepare('UPDATE notes SET content = ?, updated_at = ? WHERE id = ?').run(
    content,
    timestamp,
    id,
  );
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    content,
    createdAt: row.created_at,
    updatedAt: timestamp,
  };
}

/**
 * Rename a note: move the file inside its current directory and update the
 * index `title` / `rel_path` / `updated_at`. The frontmatter is untouched
 * (title is the filename). A name collision gets a numeric suffix.
 */
export async function renameNote(
  db: DatabaseSync,
  root: string,
  id: string,
  title: string,
): Promise<Note | null> {
  const row = findLiveRow(db, id);
  if (row === null || row.rel_path === null) return null;

  const parent = path.posix.dirname(row.rel_path);
  const dirRel = parent === '.' ? '' : parent;
  const taken = collectRelPaths(db).filter(
    (relPath) => relPath !== row.rel_path,
  );
  const relPath = uniqueRelPath(dirRel, title, taken);

  await moveVaultFile(root, row.rel_path, relPath);

  const timestamp = now();
  db.prepare(
    'UPDATE notes SET title = ?, rel_path = ?, updated_at = ? WHERE id = ?',
  ).run(title, relPath, timestamp, id);
  return {
    id: row.id,
    folderId: row.folder_id,
    title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: timestamp,
  };
}

/**
 * Soft-delete a note: stamp frontmatter `deleted` + `updated` and set the
 * index `deleted_at`. The file stays on disk. A missing row or unreadable
 * file is a no-op.
 */
export async function deleteNote(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<void> {
  const row = findLiveRow(db, id);
  if (row === null || row.rel_path === null) return;

  const read = await readVaultFile(root, row.rel_path);
  if (!read.ok) return;

  const timestamp = now();
  await writeVaultFile(
    root,
    row.rel_path,
    { ...read.data, deleted: timestamp, updated: timestamp },
    read.body,
  );
  db.prepare(
    'UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?',
  ).run(timestamp, timestamp, id);
}

/**
 * Restore a trashed note: drop the frontmatter `deleted` marker, bump
 * `updated`, and clear the index `deleted_at`. Returns `null` when the note is
 * not in the trash or the file cannot be read.
 */
export async function restoreNote(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<Note | null> {
  const row = findTrashedRow(db, id);
  if (row === null || row.rel_path === null) return null;

  const read = await readVaultFile(root, row.rel_path);
  if (!read.ok) return null;

  const timestamp = now();
  // `deleted: undefined` is skipped by the serializer, so the marker is gone.
  const data: FrontmatterData = {
    ...read.data,
    deleted: undefined,
    updated: timestamp,
  };
  await writeVaultFile(root, row.rel_path, data, read.body);

  db.prepare(
    'UPDATE notes SET deleted_at = NULL, updated_at = ? WHERE id = ?',
  ).run(timestamp, id);
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: timestamp,
  };
}

/**
 * Permanently delete a trashed note: remove its `.md` file and its `notes` /
 * `note_tags` index rows. Returns `false` for a note that is not in the trash.
 */
export async function purgeNote(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<boolean> {
  const row = findTrashedRow(db, id);
  if (row === null) return false;

  if (row.rel_path !== null) await deleteVaultFile(root, row.rel_path);
  db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(id);
  db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  return true;
}

/** Purge every trashed note; returns how many were purged. */
export async function purgeAllTrashed(
  db: DatabaseSync,
  root: string,
): Promise<number> {
  const rows = db
    .prepare('SELECT id FROM notes WHERE deleted_at IS NOT NULL')
    .all() as unknown as { id: string }[];

  let purged = 0;
  for (const row of rows) {
    if (await purgeNote(db, root, row.id)) purged += 1;
  }
  return purged;
}

/**
 * Purge trashed notes whose `deleted_at` is older than `retentionDays`
 * (default 30). A non-finite or non-positive value falls back to the default.
 */
export async function sweepExpiredTrash(
  db: DatabaseSync,
  root: string,
  retentionDays: number = DEFAULT_TRASH_RETENTION_DAYS,
): Promise<number> {
  const days =
    Number.isFinite(retentionDays) && retentionDays > 0
      ? Math.round(retentionDays)
      : DEFAULT_TRASH_RETENTION_DAYS;
  const cutoff = now() - days * MS_PER_DAY;

  const rows = db
    .prepare(
      'SELECT id FROM notes WHERE deleted_at IS NOT NULL AND deleted_at <= ?',
    )
    .all(cutoff) as unknown as { id: string }[];

  let purged = 0;
  for (const row of rows) {
    if (await purgeNote(db, root, row.id)) purged += 1;
  }
  return purged;
}

// ---------------------------------------------------------------------------
// Folders
//
// A folder's id is its vault-root-relative POSIX directory path (`''` is never
// a row; a top-level folder has `parent_id = null`). The directory is the
// source of truth; `folders` is a derived index. Empty folders are persisted
// with an empty `.gitkeep` marker so a rescan keeps the row.
// ---------------------------------------------------------------------------

interface FolderRow {
  id: string;
  parent_id: string | null;
  name: string;
  created_at: number;
  updated_at: number;
}

const FOLDER_COLUMNS = 'id, parent_id, name, created_at, updated_at';

function findFolderRow(db: DatabaseSync, id: string): FolderRow | null {
  const row = db
    .prepare(
      `SELECT ${FOLDER_COLUMNS} FROM folders WHERE id = ? AND deleted_at IS NULL`,
    )
    .get(id) as unknown as FolderRow | undefined;
  return row ?? null;
}

function toFolder(row: FolderRow): Folder {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Folder ids already claimed by an index row (including deleted ones). */
function collectFolderIds(db: DatabaseSync): string[] {
  const rows = db.prepare('SELECT id FROM folders').all() as unknown as {
    id: string;
  }[];
  return rows.map((row) => row.id);
}

/**
 * Pick a free folder id under `parentId` for `name`, using the same
 * case-insensitive ` (2)`, ` (3)`, … convention as `uniqueRelPath`.
 */
function uniqueFolderId(
  parentId: string | null,
  name: string,
  taken: Iterable<string>,
): string {
  const parent = parentId ?? '';
  const takenSet = new Set(Array.from(taken, (id) => id.toLowerCase()));
  const join = (segment: string): string =>
    parent === '' ? segment : `${parent}/${segment}`;

  const stem = sanitizeFileName(name);
  let candidate = stem;
  let counter = 2;
  while (takenSet.has(join(candidate).toLowerCase())) {
    candidate = `${stem} (${counter})`;
    counter += 1;
  }
  return join(candidate);
}

/** Rewrite a path that is, or lives under, `oldId` onto `newId`. */
function rewritePath(value: string, oldId: string, newId: string): string {
  if (value === oldId) return newId;
  if (value.startsWith(`${oldId}/`)) {
    return `${newId}${value.slice(oldId.length)}`;
  }
  return value;
}

/**
 * Create a folder directory plus its index row. The id is the directory's
 * vault-relative POSIX path; an empty `.gitkeep` file keeps the folder alive
 * through rescans. A name collision gets a numeric suffix.
 */
export async function createFolder(
  db: DatabaseSync,
  root: string,
  input: { name: string; parentId?: string | null },
): Promise<Folder> {
  const parentId = input.parentId ?? null;
  const relDir = uniqueFolderId(parentId, input.name, collectFolderIds(db));
  const name = path.posix.basename(relDir);
  const timestamp = now();

  await fs.mkdir(resolveWithinVault(root, relDir), { recursive: true });
  await fs.writeFile(
    resolveWithinVault(root, `${relDir}/.gitkeep`),
    '',
    'utf-8',
  );

  db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, NULL)`,
  ).run(relDir, name, parentId, timestamp, timestamp);

  return {
    id: relDir,
    parentId,
    name,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * Rename a folder: move the directory and rewrite every descendant folder id
 * and note `folder_id` / `rel_path` that carries the old prefix. The folder
 * `name` / `updated_at` move too. Returns `null` for a missing/deleted folder.
 */
export async function renameFolder(
  db: DatabaseSync,
  root: string,
  id: string,
  name: string,
): Promise<Folder | null> {
  const row = findFolderRow(db, id);
  if (row === null) return null;

  const taken = collectFolderIds(db).filter((folderId) => folderId !== id);
  const newId = uniqueFolderId(row.parent_id, name, taken);
  const newName = path.posix.basename(newId);
  const timestamp = now();

  if (newId !== id) {
    const from = resolveWithinVault(root, id);
    const to = resolveWithinVault(root, newId);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.rename(from, to);
  }

  const folders = db
    .prepare('SELECT id, name, parent_id FROM folders')
    .all() as unknown as {
    id: string;
    name: string;
    parent_id: string | null;
  }[];
  const affectedFolders = folders.filter(
    (folder) => folder.id === id || folder.id.startsWith(`${id}/`),
  );
  const notes = db
    .prepare('SELECT id, folder_id, rel_path FROM notes')
    .all() as unknown as {
    id: string;
    folder_id: string | null;
    rel_path: string | null;
  }[];
  const affectedNotes = notes.filter(
    (note) => note.rel_path !== null && note.rel_path.startsWith(`${id}/`),
  );

  db.exec('BEGIN');
  try {
    const updateFolderId = db.prepare(
      'UPDATE folders SET id = ?, parent_id = ? WHERE id = ?',
    );
    for (const folder of affectedFolders) {
      updateFolderId.run(
        rewritePath(folder.id, id, newId),
        folder.parent_id === null
          ? null
          : rewritePath(folder.parent_id, id, newId),
        folder.id,
      );
    }

    const updateNotePath = db.prepare(
      'UPDATE notes SET folder_id = ?, rel_path = ? WHERE id = ?',
    );
    for (const note of affectedNotes) {
      updateNotePath.run(
        note.folder_id === null ? null : rewritePath(note.folder_id, id, newId),
        note.rel_path === null ? null : rewritePath(note.rel_path, id, newId),
        note.id,
      );
    }

    db.prepare('UPDATE folders SET name = ?, updated_at = ? WHERE id = ?').run(
      newName,
      timestamp,
      newId,
    );
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const updated = findFolderRow(db, newId);
  return updated === null ? null : toFolder(updated);
}

/**
 * Soft-delete a folder and every descendant: trash each live note via
 * frontmatter `deleted` / `updated` (the `.md` files stay on disk as trash),
 * drop the descendant `.gitkeep` markers and `folders` index rows. Returns the
 * ids of the notes that were trashed. A rescan does not resurrect the folder
 * because the directory now holds only trashed notes.
 */
export async function deleteFolder(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<string[]> {
  const folderIds = new Set(
    collectFolderIds(db).filter(
      (folderId) => folderId === id || folderId.startsWith(`${id}/`),
    ),
  );

  const liveNotes = db
    .prepare(
      'SELECT id, folder_id, rel_path FROM notes WHERE deleted_at IS NULL',
    )
    .all() as unknown as {
    id: string;
    folder_id: string | null;
    rel_path: string | null;
  }[];
  const targets = liveNotes.filter(
    (note) =>
      note.rel_path !== null &&
      note.folder_id !== null &&
      (note.folder_id === id || note.folder_id.startsWith(`${id}/`)),
  );

  const timestamp = now();
  const trashed: string[] = [];
  for (const note of targets) {
    const relPath = note.rel_path;
    if (relPath === null) continue;
    const read = await readVaultFile(root, relPath);
    if (!read.ok) continue;
    await writeVaultFile(
      root,
      relPath,
      { ...read.data, deleted: timestamp, updated: timestamp },
      read.body,
    );
    trashed.push(note.id);
  }

  for (const folderId of folderIds) {
    await fs
      .rm(resolveWithinVault(root, `${folderId}/.gitkeep`), { force: true })
      .catch(() => undefined);
  }

  db.exec('BEGIN');
  try {
    const markDeleted = db.prepare(
      'UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?',
    );
    for (const noteId of trashed) {
      markDeleted.run(timestamp, timestamp, noteId);
    }

    const removeFolder = db.prepare('DELETE FROM folders WHERE id = ?');
    for (const folderId of folderIds) removeFolder.run(folderId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return trashed;
}
