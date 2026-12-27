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

import {
  getNoteTags,
  type Folder,
  type Note,
  type Tag,
} from '../db/repositories';
import { DEFAULT_TRASH_RETENTION_DAYS } from '../db/settings-model';
import type { FrontmatterData } from './frontmatter';
import {
  pruneTagRegistry,
  readTagRegistry,
  registerTags,
  removeTagFromRegistry,
  renameTagInRegistry,
} from './tag-meta';
import {
  deleteVaultFile,
  moveVaultFile,
  readVaultFile,
  resolveWithinVault,
  sanitizeFileName,
  titleFromFileName,
  uniqueRelPath,
  writeVaultFile,
} from './vault-store';
import { enqueueVaultMutation } from './vault-mutation-queue';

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
 * Move a note into another folder (`null` = vault root) by moving its file
 * and updating the index `folder_id` / `rel_path` / `updated_at`. The filename
 * is preserved; a collision in the target folder gets a numeric suffix.
 * Returns `null` for a missing/trashed note or an unknown target folder.
 */
export async function moveNote(
  db: DatabaseSync,
  root: string,
  id: string,
  folderId: string | null,
): Promise<Note | null> {
  const row = findLiveRow(db, id);
  if (row === null || row.rel_path === null) return null;
  if (folderId !== null && findFolderRow(db, folderId) === null) return null;
  if (row.folder_id === folderId) return toNote(row);

  const stem = titleFromFileName(path.posix.basename(row.rel_path));
  const taken = collectRelPaths(db).filter(
    (relPath) => relPath !== row.rel_path,
  );
  const relPath = uniqueRelPath(folderId ?? '', stem, taken);

  await moveVaultFile(root, row.rel_path, relPath);

  const timestamp = now();
  db.prepare(
    'UPDATE notes SET folder_id = ?, rel_path = ?, updated_at = ? WHERE id = ?',
  ).run(folderId, relPath, timestamp, id);
  return {
    id: row.id,
    folderId,
    title: row.title,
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
export function purgeNote(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<boolean> {
  return enqueueVaultMutation(root, async () => {
    const row = findTrashedRow(db, id);
    if (row === null) return false;

    if (row.rel_path !== null) await deleteVaultFile(root, row.rel_path);
    db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(id);
    db.prepare('DELETE FROM notes WHERE id = ?').run(id);
    await pruneUnusedTags(db, root);
    return true;
  });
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

// ---------------------------------------------------------------------------
// Tags
//
// A tag owns no file: it lives in the `tags:` array of each note's
// frontmatter, so the `tags` / `note_tags` tables are a derived index exactly
// like `notes` / `folders`. The id convention matches `vault-index`
// (`tag:<lowercased name>`) and the first-seen spelling is kept as `tags.name`.
// Every mutator writes the affected files first and only then rebuilds the
// index rows for the touched note(s).
// ---------------------------------------------------------------------------

const TAG_PREFIX = 'tag:';

interface TagRow {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
}

const TAG_COLUMNS = 'id, name, created_at, updated_at';

function toTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Trim a tag name/id and drop a leading `tag:`; `''` is not a tag. */
function normalizeTagName(raw: string): string {
  const trimmed = raw.trim();
  const decoded = trimmed.toLowerCase().startsWith(TAG_PREFIX)
    ? trimmed.slice(TAG_PREFIX.length)
    : trimmed;
  return decoded.trim();
}

/** Canonical index id for a tag name (the `vault-index` convention). */
function tagIdFor(name: string): string {
  return `${TAG_PREFIX}${name.toLowerCase()}`;
}

function findTagRow(db: DatabaseSync, id: string): TagRow | null {
  const row = db
    .prepare(`SELECT ${TAG_COLUMNS} FROM tags WHERE id = ?`)
    .get(id) as unknown as TagRow | undefined;
  return row ?? null;
}

/** Any note row (live or trashed); the caller decides what to do with it. */
function findNoteRow(db: DatabaseSync, id: string): NoteRow | null {
  const row = db
    .prepare(`SELECT ${NOTE_COLUMNS} FROM notes WHERE id = ?`)
    .get(id) as unknown as NoteRow | undefined;
  return row ?? null;
}

/** Dedupe tag names case-insensitively, preserving first-seen order. */
function dedupeTagNames(names: Iterable<string>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

/** A note's frontmatter `tags` as a string array (missing/non-array ⇒ `[]`). */
function readTagNames(data: FrontmatterData): string[] {
  const raw = data.tags;
  if (!Array.isArray(raw)) return [];
  return raw.filter((value): value is string => typeof value === 'string');
}

/**
 * Replace every entry matching `oldName` (case-insensitive) with `newName`,
 * deduping the result. When the old name is absent the new name is appended so
 * the link being re-pointed stays reflected in the file.
 */
function replaceTagName(
  names: string[],
  oldName: string,
  newName: string,
): string[] {
  const oldKey = oldName.toLowerCase();
  const hasOld = names.some((name) => name.toLowerCase() === oldKey);
  const replaced = names.map((name) =>
    name.toLowerCase() === oldKey ? newName : name,
  );
  if (!hasOld) replaced.push(newName);
  return dedupeTagNames(replaced);
}

/**
 * Rebuild one note's `note_tags` links in a transaction: drop its old rows,
 * upsert the `tags` rows for `links` and insert a fresh `note_tags` row per
 * link. Tags with no remaining links are pruned by `pruneUnusedTags`.
 */
function rebuildNoteTagLinks(
  db: DatabaseSync,
  noteId: string,
  links: { id: string; name: string }[],
  timestamp: number,
): void {
  const previous = db
    .prepare('SELECT DISTINCT tag_id FROM note_tags WHERE note_id = ?')
    .all(noteId) as unknown as { tag_id: string }[];

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(noteId);

    const upsertTag = db.prepare(
      `INSERT INTO tags (id, name, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, NULL)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, deleted_at = NULL, updated_at = excluded.updated_at`,
    );
    const insertLink = db.prepare(
      `INSERT INTO note_tags
         (id, note_id, tag_id, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, NULL)`,
    );
    for (const link of links) {
      upsertTag.run(link.id, link.name, timestamp, timestamp);
      insertLink.run(
        `${noteId}:${link.id}`,
        noteId,
        link.id,
        timestamp,
        timestamp,
      );
    }

    const countLinks = db.prepare(
      'SELECT COUNT(*) AS n FROM note_tags WHERE tag_id = ?',
    );
    const deleteTag = db.prepare('DELETE FROM tags WHERE id = ?');
    for (const prev of previous) {
      const count = countLinks.get(prev.tag_id) as unknown as { n: number };
      if (count.n === 0) deleteTag.run(prev.tag_id);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/**
 * Delete tags that no note carries from both the DB index and the registry.
 * Runs after explicit tag edits and purge so unused tags do not linger in the
 * tag panel or `.notia/tags.json`. The registry write is skipped when nothing
 * changed (see `updateTagRegistry`).
 */
async function pruneUnusedTags(db: DatabaseSync, root: string): Promise<void> {
  db.exec(
    `DELETE FROM tags
     WHERE id NOT IN (SELECT DISTINCT tag_id FROM note_tags)`,
  );
  const used = db
    .prepare('SELECT DISTINCT tag_id AS id FROM note_tags')
    .all() as unknown as { id: string }[];
  await pruneTagRegistry(
    root,
    used.map((row) => row.id),
  );
}

/**
 * Replace a note's tag set. The canonical names (reusing an existing tag row's
 * spelling, otherwise the decoded input) are written into the note's
 * frontmatter `tags` array; then the note's `note_tags` links are rebuilt.
 * Returns `[]` for a missing note or an unreadable/malformed file (never
 * clobbered). Mutations for the same note are serialized so concurrent edits
 * do not overwrite each other.
 */
export function setNoteTags(
  db: DatabaseSync,
  root: string,
  noteId: string,
  tagIds: string[],
): Promise<Tag[]> {
  return enqueueVaultMutation(root, () =>
    setNoteTagsNow(db, root, noteId, tagIds),
  );
}

async function setNoteTagsNow(
  db: DatabaseSync,
  root: string,
  noteId: string,
  tagIds: string[],
): Promise<Tag[]> {
  const note = findLiveRow(db, noteId);
  if (note === null || note.rel_path === null) return [];

  const read = await readVaultFile(root, note.rel_path);
  if (!read.ok) return [];

  return applyNoteTagNames(db, root, note, read, tagIds);
}

/**
 * Add a tag by name to a live note in one serialized operation: existing
 * names (case-insensitive) keep their stored spelling / registry metadata and
 * unknown names are created only together with the link, so the new tag is
 * never left unattached for pruning. Returns the note's tags and whether the
 * tag was newly attached (`added: false` when the name was already present, in
 * which case the note file is not rewritten), or empty tags with `added: false`
 * for a missing/trashed note or unreadable file.
 */
export interface AddTagToNoteResult {
  tags: Tag[];
  /** `false` when the note already carried the tag (no write was needed). */
  added: boolean;
}

export function addTagToNote(
  db: DatabaseSync,
  root: string,
  noteId: string,
  name: string,
): Promise<AddTagToNoteResult> {
  const normalized = normalizeTagName(name);
  if (normalized === '') {
    return Promise.reject(new Error('tag name must not be empty'));
  }
  return enqueueVaultMutation(root, async () => {
    const note = findLiveRow(db, noteId);
    if (note === null || note.rel_path === null) {
      return { tags: [], added: false };
    }

    const read = await readVaultFile(root, note.rel_path);
    if (!read.ok) return { tags: [], added: false };

    const current = readTagNames(read.data);
    const id = tagIdFor(normalized);
    if (current.some((value) => tagIdFor(normalizeTagName(value)) === id)) {
      return { tags: getNoteTags(db, note.id), added: false };
    }

    const tags = await applyNoteTagNames(db, root, note, read, [
      ...current,
      normalized,
    ]);
    return { tags, added: true };
  });
}

/**
 * Remove one tag (by id) from a live note inside the vault mutation queue.
 * Reads the current frontmatter and removes only that tag, so a queued add
 * that already ran is never overwritten by a stale id list from the renderer.
 * Returns the note's tags after the update, or `[]` for a missing note or
 * unreadable file.
 */
export function removeTagFromNote(
  db: DatabaseSync,
  root: string,
  noteId: string,
  tagId: string,
): Promise<Tag[]> {
  const targetId = tagIdFor(normalizeTagName(tagId));
  return enqueueVaultMutation(root, async () => {
    const note = findLiveRow(db, noteId);
    if (note === null || note.rel_path === null) return [];

    const read = await readVaultFile(root, note.rel_path);
    if (!read.ok) return [];

    const current = readTagNames(read.data);
    const remaining = current.filter(
      (value) => tagIdFor(normalizeTagName(value)) !== targetId,
    );
    if (remaining.length === current.length) {
      return getNoteTags(db, note.id);
    }
    return applyNoteTagNames(db, root, note, read, remaining);
  });
}

/** Persist the requested tag names and rebuild this note's links. */
async function applyNoteTagNames(
  db: DatabaseSync,
  root: string,
  note: NoteRow,
  read: Extract<Awaited<ReturnType<typeof readVaultFile>>, { ok: true }>,
  names: readonly string[],
): Promise<Tag[]> {
  const relPath = note.rel_path;
  if (relPath === null) return [];

  const registry = await readTagRegistry(root);
  const registryById = new Map(registry.tags.map((tag) => [tag.id, tag]));
  const links = dedupeTagNames(
    names.map(normalizeTagName).filter((name) => name !== ''),
  ).map((name) => {
    const id = tagIdFor(name);
    const existing = findTagRow(db, id);
    return {
      id,
      name: existing?.name ?? registryById.get(id)?.name ?? name,
    };
  });

  const timestamp = now();
  await writeVaultFile(
    root,
    relPath,
    { ...read.data, tags: links.map((link) => link.name) },
    read.body,
  );
  rebuildNoteTagLinks(db, note.id, links, timestamp);
  await registerTags(root, links);
  await pruneUnusedTags(db, root);

  return getNoteTags(db, note.id);
}

/**
 * Create a tag, or return the existing one with the same
 * `tag:<lowercased name>` id (never a duplicate).
 *
 * The tag is also written to `.notia/tags.json` so it keeps its presentation
 * metadata while attached. The editor flow uses `addTagToNote` instead so
 * creation and assignment happen together; explicit tag edits and purge prune
 * tags that no note carries.
 */
export function createTag(
  db: DatabaseSync,
  root: string,
  name: string,
): Promise<Tag> {
  return enqueueVaultMutation(root, () => createTagNow(db, root, name));
}

async function createTagNow(
  db: DatabaseSync,
  root: string,
  name: string,
): Promise<Tag> {
  const normalized = normalizeTagName(name);
  if (normalized === '') throw new Error('tag name must not be empty');

  const id = tagIdFor(normalized);
  const registry = await readTagRegistry(root);
  const registered = registry.tags.find((tag) => tag.id === id);
  const existing = findTagRow(db, id);

  if (existing !== null) {
    await registerTags(root, [{ id, name: existing.name }]);
    return toTag(existing);
  }

  const displayName = registered?.name ?? normalized;
  const timestamp = now();
  db.prepare(
    `INSERT INTO tags (id, name, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, NULL)`,
  ).run(id, displayName, timestamp, timestamp);
  await registerTags(root, [{ id, name: displayName }]);
  return {
    id,
    name: displayName,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * Rename a tag: rewrite the OLD name (case-insensitive) to the new trimmed
 * name in every linked note's frontmatter, then re-point the index. Returns
 * `null` for a missing tag. When the new name already exists the links are
 * merged into the existing tag and the old row is dropped (the existing row's
 * stored spelling wins, so a rebuild stays stable).
 */
export function renameTag(
  db: DatabaseSync,
  root: string,
  id: string,
  name: string,
): Promise<Tag | null> {
  return enqueueVaultMutation(root, () => renameTagNow(db, root, id, name));
}

async function renameTagNow(
  db: DatabaseSync,
  root: string,
  id: string,
  name: string,
): Promise<Tag | null> {
  const normalized = normalizeTagName(name);
  if (normalized === '') throw new Error('tag name must not be empty');

  const row = findTagRow(db, id);
  const registry = await readTagRegistry(root);
  const entry = registry.tags.find((tag) => tag.id === id);
  // A 0-note registry tag has no DB row but still must be renameable.
  if (row === null && entry === undefined) return null;

  const oldName = row?.name ?? entry!.name;
  const newId = tagIdFor(normalized);
  const timestamp = now();

  if (row !== null) {
    const linked = db
      .prepare('SELECT DISTINCT note_id FROM note_tags WHERE tag_id = ?')
      .all(id) as unknown as { note_id: string }[];

    for (const link of linked) {
      const note = findNoteRow(db, link.note_id);
      if (note === null || note.rel_path === null) continue;
      const read = await readVaultFile(root, note.rel_path);
      if (!read.ok) continue;
      await writeVaultFile(
        root,
        note.rel_path,
        {
          ...read.data,
          tags: replaceTagName(readTagNames(read.data), oldName, normalized),
        },
        read.body,
      );
    }
  }

  if (newId === id) {
    if (row !== null) {
      db.prepare('UPDATE tags SET name = ?, updated_at = ? WHERE id = ?').run(
        normalized,
        timestamp,
        id,
      );
    }
    await renameTagInRegistry(root, id, newId, normalized);
    const updated = findTagRow(db, id);
    if (updated !== null) return toTag(updated);
    const after = await readTagRegistry(root);
    const moved = after.tags.find((tag) => tag.id === id);
    return {
      id,
      name: moved?.name ?? normalized,
      createdAt: 0,
      updatedAt: timestamp,
    };
  }

  if (row !== null) {
    const target = findTagRow(db, newId);
    db.exec('BEGIN');
    try {
      if (target !== null) {
        // Merge: a note carrying both tags keeps a single link to the survivor.
        db.prepare(
          `DELETE FROM note_tags
           WHERE tag_id = ?
             AND note_id IN (SELECT note_id FROM note_tags WHERE tag_id = ?)`,
        ).run(id, newId);
        db.prepare(
          'UPDATE note_tags SET tag_id = ?, id = note_id || ? WHERE tag_id = ?',
        ).run(newId, `:${newId}`, id);
        db.prepare('DELETE FROM tags WHERE id = ?').run(id);
        db.prepare('UPDATE tags SET updated_at = ? WHERE id = ?').run(
          timestamp,
          newId,
        );
      } else {
        db.prepare(
          'UPDATE note_tags SET tag_id = ?, id = note_id || ? WHERE tag_id = ?',
        ).run(newId, `:${newId}`, id);
        db.prepare('DELETE FROM tags WHERE id = ?').run(id);
        db.prepare(
          `INSERT INTO tags (id, name, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, NULL)`,
        ).run(newId, normalized, row.created_at, timestamp);
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  await renameTagInRegistry(root, id, newId, normalized);

  const result = findTagRow(db, newId);
  if (result !== null) return toTag(result);
  const after = await readTagRegistry(root);
  const moved = after.tags.find((tag) => tag.id === newId);
  return {
    id: newId,
    name: moved?.name ?? normalized,
    createdAt: 0,
    updatedAt: timestamp,
  };
}

/**
 * Delete a tag: strip its name (case-insensitive) from every linked note's
 * frontmatter, then drop its `note_tags` and `tags` rows. A missing id is a
 * no-op.
 */
export function deleteTag(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<void> {
  return enqueueVaultMutation(root, () => deleteTagNow(db, root, id));
}

async function deleteTagNow(
  db: DatabaseSync,
  root: string,
  id: string,
): Promise<void> {
  const row = findTagRow(db, id);
  const registry = await readTagRegistry(root);
  const entry = registry.tags.find((tag) => tag.id === id);
  // A 0-note registry tag has no DB row but still must be deletable.
  if (row === null && entry === undefined) return;

  const oldKey = (row?.name ?? entry!.name).toLowerCase();
  if (row !== null) {
    const linked = db
      .prepare('SELECT DISTINCT note_id FROM note_tags WHERE tag_id = ?')
      .all(id) as unknown as { note_id: string }[];

    for (const link of linked) {
      const note = findNoteRow(db, link.note_id);
      if (note === null || note.rel_path === null) continue;
      const read = await readVaultFile(root, note.rel_path);
      if (!read.ok) continue;
      const tags = readTagNames(read.data).filter(
        (name) => name.toLowerCase() !== oldKey,
      );
      await writeVaultFile(
        root,
        note.rel_path,
        { ...read.data, tags },
        read.body,
      );
    }

    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM note_tags WHERE tag_id = ?').run(id);
      db.prepare('DELETE FROM tags WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  await removeTagFromRegistry(root, id);
}

// ---------------------------------------------------------------------------
// Daily notes
//
// The daily note for a date is the file `daily/<date>.md`; its identity is the
// path, so repeated calls and rescans return the same note. The `daily` folder
// is kept alive by an empty `.gitkeep`, matching `createFolder`.
// ---------------------------------------------------------------------------

const DAILY_FOLDER_ID = 'daily';

/** Create the `daily` directory, `.gitkeep` marker and index row if absent. */
async function ensureDailyFolder(
  db: DatabaseSync,
  root: string,
): Promise<void> {
  if (findFolderRow(db, DAILY_FOLDER_ID) !== null) return;

  const timestamp = now();
  await fs.mkdir(resolveWithinVault(root, DAILY_FOLDER_ID), {
    recursive: true,
  });
  await fs.writeFile(
    resolveWithinVault(root, `${DAILY_FOLDER_ID}/.gitkeep`),
    '',
    'utf-8',
  );
  db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at, deleted_at)
     VALUES (?, ?, NULL, ?, ?, NULL)`,
  ).run(DAILY_FOLDER_ID, DAILY_FOLDER_ID, timestamp, timestamp);
}

/**
 * Return the non-trashed daily note at `daily/<date>.md`, creating the folder
 * and note when needed. `date` is used verbatim (the caller passes
 * `YYYY-MM-DD`). Idempotent across calls and stable across rescans.
 */
export async function getOrCreateDailyNote(
  db: DatabaseSync,
  root: string,
  date: string,
): Promise<Note> {
  await ensureDailyFolder(db, root);

  const relPath = `${DAILY_FOLDER_ID}/${date}.md`;
  const existing = db
    .prepare(
      `SELECT ${NOTE_COLUMNS} FROM notes
       WHERE rel_path = ? AND deleted_at IS NULL`,
    )
    .get(relPath) as unknown as NoteRow | undefined;
  if (existing !== undefined) return toNote(existing);

  return createNote(db, root, { title: date, folderId: DAILY_FOLDER_ID });
}

// ---------------------------------------------------------------------------
// Templates
//
// Templates are stored as `.md` files in `.notia/templates/` at the vault root.
// The directory is created automatically when the vault is opened.
// ---------------------------------------------------------------------------

const TEMPLATES_DIR = '.notia/templates';

/** Ensure the templates directory exists. */
export async function ensureTemplatesDir(root: string): Promise<void> {
  await fs.mkdir(resolveWithinVault(root, TEMPLATES_DIR), { recursive: true });
}

export interface TemplateMeta {
  name: string;
  filename: string;
  content: string;
}

/**
 * List all templates in `.notia/templates/`.
 * Returns an array of template metadata (name from filename, content for preview).
 * Returns empty array if directory doesn't exist or has no `.md` files.
 */
export async function listTemplates(root: string): Promise<TemplateMeta[]> {
  const templatesPath = resolveWithinVault(root, TEMPLATES_DIR);
  try {
    const entries = await fs.readdir(templatesPath);
    const markdownFiles = entries.filter((entry) => entry.endsWith('.md'));
    const templates: TemplateMeta[] = [];
    for (const file of markdownFiles) {
      const filePath = resolveWithinVault(root, `${TEMPLATES_DIR}/${file}`);
      const content = await fs.readFile(filePath, 'utf-8');
      const name = file.slice(0, -3); // remove .md extension
      templates.push({ name, filename: file, content });
    }
    // Sort by name for consistent ordering
    templates.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    return templates;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

/**
 * Read a single template file by filename.
 * Validates the filename ends with `.md` and prevents path traversal.
 * Returns the file content, or `null` if not found.
 */
export async function readTemplate(
  root: string,
  filename: string,
): Promise<string | null> {
  if (!filename.endsWith('.md')) return null;
  // Prevent path traversal: filename must not contain path separators
  if (filename.includes('/') || filename.includes('\\')) return null;

  const filePath = resolveWithinVault(root, `${TEMPLATES_DIR}/${filename}`);
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}
