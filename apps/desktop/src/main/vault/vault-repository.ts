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
import * as path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import type { Note } from '../db/repositories';
import { DEFAULT_TRASH_RETENTION_DAYS } from '../db/settings-model';
import type { FrontmatterData } from './frontmatter';
import {
  deleteVaultFile,
  moveVaultFile,
  readVaultFile,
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
