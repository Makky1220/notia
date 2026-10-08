import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import {
  DEFAULT_TRASH_RETENTION_DAYS,
  mergeSettings,
  type AppSettings,
} from './settings-model';

export interface Note {
  id: string;
  folderId: string | null;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface Folder {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: number;
  updatedAt: number;
}

type TreeItemBase = { id: string; name: string };
export type TreeItem =
  | (TreeItemBase & {
      type: 'folder';
      parentId: string | null;
      children: TreeItem[];
    })
  | (TreeItemBase & {
      type: 'note';
      title: string;
      folderId: string | null;
      updatedAt: number;
    });

export interface SearchResult {
  id: string;
  title: string;
  folderId: string | null;
  snippet: string;
}

/** ゴミ箱一覧に表示するノート（`deleted_at` 有り、`purged_at` 無し）。 */
export interface TrashedNote {
  id: string;
  folderId: string | null;
  title: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number;
}

/** Local (device-only) settings row key; per-user key is used once synced. */
export const LOCAL_USER_ID = 'local';

/** 同期エンティティ種別（サーバーの changes テーブルと対応）。 */
export type SyncEntity = 'note' | 'folder' | 'settings' | 'tag' | 'note_tag';

/**
 * 変更を同期 outbox に登録する（dirty フラグ）。
 * push 成功 or サーバー勝ちの引き戻し適用時に除去される。
 * 冪等: 既に未同期なら何もしない。
 */
export function enqueueChange(
  db: DatabaseSync,
  entity: SyncEntity,
  id: string,
): void {
  db.prepare(
    `INSERT INTO outbox (entity, entity_id, created_at)
     VALUES (?, ?, ?)
     ON CONFLICT(entity, entity_id) DO NOTHING`,
  ).run(entity, id, now());
}

interface NoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
}

interface FolderRow {
  id: string;
  parent_id: string | null;
  name: string;
  created_at: number;
  updated_at: number;
}

interface TagRow {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
}

interface NoteTagRow {
  id: string;
  note_id: string;
  tag_id: string;
  created_at: number;
  updated_at: number;
}

const now = (): number => Date.now();
const newId = (): string => randomUUID();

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

function toFolder(row: FolderRow): Folder {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------------------------------------------------------------------------
// Folders
// ---------------------------------------------------------------------------

export function listFolders(db: DatabaseSync): Folder[] {
  const rows = db
    .prepare(
      `SELECT id, parent_id, name, created_at, updated_at
       FROM folders WHERE deleted_at IS NULL
       ORDER BY name COLLATE NOCASE`,
    )
    .all() as unknown as FolderRow[];
  return rows.map(toFolder);
}

export function getFolder(db: DatabaseSync, id: string): Folder | null {
  const row = db
    .prepare(
      `SELECT id, parent_id, name, created_at, updated_at
       FROM folders WHERE id = ? AND deleted_at IS NULL`,
    )
    .get(id) as unknown as FolderRow | undefined;
  return row ? toFolder(row) : null;
}

export function createFolder(
  db: DatabaseSync,
  input: { name: string; parentId?: string | null },
): Folder {
  const id = newId();
  const timestamp = now();
  db.prepare(
    `INSERT INTO folders (id, name, parent_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(id, input.name, input.parentId ?? null, timestamp, timestamp);
  enqueueChange(db, 'folder', id);
  return {
    id,
    parentId: input.parentId ?? null,
    name: input.name,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function renameFolder(
  db: DatabaseSync,
  id: string,
  name: string,
): Folder | null {
  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE folders SET name = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .run(name, timestamp, id);
  if (result.changes === 0) return null;
  enqueueChange(db, 'folder', id);
  return getFolder(db, id);
}

/**
 * Soft-delete a folder and every descendant folder/note.
 * Returns the ids of all notes that were deleted (for tab cleanup).
 */
export function deleteFolder(db: DatabaseSync, id: string): string[] {
  const allFolders = listFolders(db);
  const allNotes = listNotes(db);
  const folderIds = new Set<string>();
  const collect = (folderId: string): void => {
    folderIds.add(folderId);
    for (const f of allFolders) {
      if (f.parentId === folderId) collect(f.id);
    }
  };
  collect(id);

  const timestamp = now();
  for (const folderId of folderIds) {
    db.prepare(
      `UPDATE folders SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    ).run(timestamp, timestamp, folderId);
    enqueueChange(db, 'folder', folderId);
  }
  const deletedNoteIds: string[] = [];
  for (const n of allNotes) {
    if (folderIds.has(n.folderId ?? '')) {
      db.prepare(
        `UPDATE notes SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`,
      ).run(timestamp, timestamp, n.id);
      enqueueChange(db, 'note', n.id);
      deletedNoteIds.push(n.id);
    }
  }
  return deletedNoteIds;
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

export function listNotes(db: DatabaseSync, folderId?: string | null): Note[] {
  const rows = (folderId === undefined
    ? db
        .prepare(
          `SELECT id, folder_id, title, content, created_at, updated_at
             FROM notes WHERE deleted_at IS NULL
             ORDER BY title COLLATE NOCASE`,
        )
        .all()
    : db
        .prepare(
          `SELECT id, folder_id, title, content, created_at, updated_at
             FROM notes WHERE deleted_at IS NULL AND folder_id = ?
             ORDER BY title COLLATE NOCASE`,
        )
        .all(folderId)) as unknown as NoteRow[];
  return rows.map(toNote);
}

export function getNote(db: DatabaseSync, id: string): Note | null {
  const row = db
    .prepare(
      `SELECT id, folder_id, title, content, created_at, updated_at
       FROM notes WHERE id = ? AND deleted_at IS NULL`,
    )
    .get(id) as unknown as NoteRow | undefined;
  return row ? toNote(row) : null;
}

export function createNote(
  db: DatabaseSync,
  input: { title: string; folderId?: string | null; content?: string },
): Note {
  const id = newId();
  const timestamp = now();
  db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.folderId ?? null,
    input.title,
    input.content ?? '',
    timestamp,
    timestamp,
  );
  enqueueChange(db, 'note', id);
  return {
    id,
    folderId: input.folderId ?? null,
    title: input.title,
    content: input.content ?? '',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function saveNoteContent(
  db: DatabaseSync,
  id: string,
  content: string,
): Note | null {
  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE notes SET content = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .run(content, timestamp, id);
  if (result.changes === 0) return null;
  enqueueChange(db, 'note', id);
  return getNote(db, id);
}

export function renameNote(
  db: DatabaseSync,
  id: string,
  title: string,
): Note | null {
  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE notes SET title = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .run(title, timestamp, id);
  if (result.changes === 0) return null;
  enqueueChange(db, 'note', id);
  return getNote(db, id);
}

export function deleteNote(db: DatabaseSync, id: string): void {
  const timestamp = now();
  db.prepare(
    `UPDATE notes SET deleted_at = ?, updated_at = ?
     WHERE id = ? AND deleted_at IS NULL`,
  ).run(timestamp, timestamp, id);
  enqueueChange(db, 'note', id);
}

// ---------------------------------------------------------------------------
// Trash (soft-deleted notes with optional purge marker)
// ---------------------------------------------------------------------------

/**
 * ゴミ箱一覧: `deleted_at` が立ち、`purged_at` が立っていないノートのみ。
 * 削除日時の降順（新しい順）。
 */
export function listTrashedNotes(db: DatabaseSync): TrashedNote[] {
  const rows = db
    .prepare(
      `SELECT id, folder_id, title, created_at, updated_at, deleted_at
       FROM notes
       WHERE deleted_at IS NOT NULL AND purged_at IS NULL
       ORDER BY deleted_at DESC`,
    )
    .all() as unknown as (NoteRow & { deleted_at: number })[];
  return rows.map((row) => ({
    id: row.id,
    folderId: row.folder_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  }));
}

/** ゴミ箱から復元: `deleted_at` を NULL に戻し、同期 outbox に登録する。
 *  すでに purged 済み、または存在しない場合は null。 */
export function restoreNote(db: DatabaseSync, id: string): Note | null {
  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE notes SET deleted_at = NULL, updated_at = ?
       WHERE id = ? AND deleted_at IS NOT NULL AND purged_at IS NULL`,
    )
    .run(timestamp, id);
  if (result.changes === 0) return null;
  enqueueChange(db, 'note', id);
  return getNote(db, id);
}

/**
 * 完全削除（purge）: `purged_at = now` を立て、一覧・同期対象から即座に除外する。
 * ローカルには行を残し、同期で「消えた」を伝搬させる。紐づく note_tags も
 * まとめて purged にする（孤児化防止）。
 * 対象外（存在しない / ゴミ箱にない / すでに purged）なら false。
 */
export function purgeNote(db: DatabaseSync, id: string): boolean {
  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE notes SET purged_at = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NOT NULL AND purged_at IS NULL`,
    )
    .run(timestamp, timestamp, id);
  if (result.changes === 0) return false;
  enqueueChange(db, 'note', id);

  const links = db
    .prepare(
      `SELECT id FROM note_tags
       WHERE note_id = ? AND purged_at IS NULL`,
    )
    .all(id) as unknown as { id: string }[];
  for (const link of links) {
    db.prepare(
      `UPDATE note_tags SET purged_at = ?, updated_at = ? WHERE id = ?`,
    ).run(timestamp, timestamp, link.id);
    enqueueChange(db, 'note_tag', link.id);
  }
  return true;
}

/** ゴミ箱を空にする: 全ゴミノートを purge し、purge に成功した件数を返す。 */
export function purgeAllTrashed(db: DatabaseSync): number {
  const trashed = listTrashedNotes(db);
  let purged = 0;
  for (const note of trashed) {
    if (purgeNote(db, note.id)) purged += 1;
  }
  return purged;
}

/**
 * 自動 purge: `deleted_at` が retention 日数（既定 30 日）を超えたゴミノートを
 * purge する。不正値（0 以下 / 非数値）は既定値へ落とす。purge 件数を返す。
 */
export function sweepExpiredTrash(
  db: DatabaseSync,
  retentionDays: number = DEFAULT_TRASH_RETENTION_DAYS,
): number {
  const days =
    Number.isFinite(retentionDays) && retentionDays > 0
      ? Math.round(retentionDays)
      : DEFAULT_TRASH_RETENTION_DAYS;
  const cutoff = now() - days * 24 * 60 * 60 * 1000;
  const rows = db
    .prepare(
      `SELECT id FROM notes
       WHERE deleted_at IS NOT NULL AND purged_at IS NULL AND deleted_at <= ?`,
    )
    .all(cutoff) as unknown as { id: string }[];
  let purged = 0;
  for (const row of rows) {
    if (purgeNote(db, row.id)) purged += 1;
  }
  return purged;
}

// ---------------------------------------------------------------------------
// Daily notes (folder "daily" at root, notes titled YYYY-MM-DD)
// ---------------------------------------------------------------------------

const DAILY_FOLDER_NAME = 'daily';
const DAILY_TITLE_RE = /^\d{4}-\d{2}-\d{2}$/;

function ensureDailyFolder(db: DatabaseSync): Folder {
  const existing = listFolders(db).find(
    (f) => f.name === DAILY_FOLDER_NAME && f.parentId === null,
  );
  if (existing) return existing;
  return createFolder(db, { name: DAILY_FOLDER_NAME, parentId: null });
}

export function listDailyNotes(db: DatabaseSync): string[] {
  const daily = listFolders(db).find(
    (f) => f.name === DAILY_FOLDER_NAME && f.parentId === null,
  );
  if (!daily) return [];
  return listNotes(db, daily.id)
    .map((n) => n.title)
    .filter((title) => DAILY_TITLE_RE.test(title))
    .sort();
}

/** Return the daily note for `dateStr` (YYYY-MM-DD), creating it if missing. */
export function getOrCreateDailyNote(
  db: DatabaseSync,
  dateStr: string,
): { note: Note; created: boolean } {
  const daily = ensureDailyFolder(db);
  const existing = listNotes(db, daily.id).find((n) => n.title === dateStr);
  if (existing) return { note: existing, created: false };
  const note = createNote(db, {
    title: dateStr,
    folderId: daily.id,
    content: `# ${dateStr}\n\n`,
  });
  return { note, created: true };
}

// ---------------------------------------------------------------------------
// Tree
// ---------------------------------------------------------------------------

export function buildTree(folders: Folder[], notes: Note[]): TreeItem[] {
  const folderMap = new Map<string, TreeItem & { type: 'folder' }>();
  for (const f of folders) {
    folderMap.set(f.id, {
      type: 'folder',
      id: f.id,
      name: f.name,
      parentId: f.parentId,
      children: [],
    });
  }
  const roots: (TreeItem & { type: 'folder' })[] = [];
  for (const f of folders) {
    const node = folderMap.get(f.id)!;
    if (f.parentId !== null && folderMap.has(f.parentId)) {
      folderMap.get(f.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const noteItems: TreeItem[] = notes
    .filter((n) => n.folderId === null)
    .map((n) => ({
      type: 'note' as const,
      id: n.id,
      name: n.title,
      title: n.title,
      folderId: n.folderId,
      updatedAt: n.updatedAt,
    }));
  for (const n of notes) {
    if (n.folderId !== null && folderMap.has(n.folderId)) {
      folderMap.get(n.folderId)!.children.push({
        type: 'note' as const,
        id: n.id,
        name: n.title,
        title: n.title,
        folderId: n.folderId,
        updatedAt: n.updatedAt,
      });
    }
  }
  const sortNodes = (nodes: TreeItem[]): void => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name, 'ja');
    });
    for (const node of nodes) {
      if (node.type === 'folder') sortNodes(node.children);
    }
  };
  sortNodes(roots);
  return [...roots, ...noteItems];
}

export function getTree(db: DatabaseSync): TreeItem[] {
  return buildTree(listFolders(db), listNotes(db));
}

// ---------------------------------------------------------------------------
// Search (FTS5 trigram with LIKE fallback for short queries)
// ---------------------------------------------------------------------------

const HIGHLIGHT_OPEN = '<mark>';
const HIGHLIGHT_CLOSE = '</mark>';

export function searchNotes(db: DatabaseSync, query: string): SearchResult[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // FTS5 treats characters like "-" as query operators; reduce them to spaces
  // so user input cannot break the MATCH expression or inject column filters.
  const ftsQuery = trimmed.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  const rows =
    [...ftsQuery].length >= 3
      ? (db
          .prepare(
            `SELECT n.id, n.title, n.folder_id AS folderId,
                    highlight(note_fts, 1, ?, ?) AS snippet
             FROM note_fts
             JOIN notes n ON n.rowid = note_fts.rowid
             WHERE note_fts MATCH ? AND n.deleted_at IS NULL
             ORDER BY n.updated_at DESC
             LIMIT 100`,
          )
          .all(HIGHLIGHT_OPEN, HIGHLIGHT_CLOSE, ftsQuery) as unknown as {
          id: string;
          title: string;
          folderId: string | null;
          snippet: string;
        }[])
      : (db
          .prepare(
            `SELECT id, title, folder_id AS folderId, content
             FROM notes
             WHERE deleted_at IS NULL AND (title LIKE ? OR content LIKE ?)
             ORDER BY updated_at DESC
             LIMIT 100`,
          )
          .all(`%${trimmed}%`, `%${trimmed}%`) as unknown as {
          id: string;
          title: string;
          folderId: string | null;
          content: string;
        }[]);

  return rows.map((row) => {
    const raw = (row as { snippet?: string; content?: string }).snippet;
    const content = (row as { content?: string }).content;
    const snippet = raw ?? makeSnippet(content ?? '');
    return { id: row.id, title: row.title, folderId: row.folderId, snippet };
  });
}

function makeSnippet(content: string): string {
  const plain = content
    .replace(/[#*_`>~[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= 120) return plain;
  return `${plain.slice(0, 120)}…`;
}

// ---------------------------------------------------------------------------
// Settings (single local row; merge-based partial updates)
// ---------------------------------------------------------------------------

export function getStoredSettings(db: DatabaseSync): AppSettings {
  const row = db
    .prepare('SELECT data FROM settings WHERE user_id = ?')
    .get(LOCAL_USER_ID) as { data: string } | undefined;
  if (!row) return mergeSettings({});
  try {
    return mergeSettings(JSON.parse(row.data));
  } catch {
    return mergeSettings({});
  }
}

export function storeSettings(
  db: DatabaseSync,
  partial: Record<string, unknown>,
): AppSettings {
  const current = getStoredSettings(db);
  const next = mergeSettings({ ...current, ...partial });
  const timestamp = now();
  db.prepare(
    `INSERT INTO settings (user_id, data, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(LOCAL_USER_ID, JSON.stringify(next), timestamp);
  enqueueChange(db, 'settings', LOCAL_USER_ID);
  return next;
}

// ---------------------------------------------------------------------------
// Tags (flat, case-insensitive names) and note⇄tag assignment
// ---------------------------------------------------------------------------

export interface Tag {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteTag {
  id: string;
  noteId: string;
  tagId: string;
  createdAt: number;
  updatedAt: number;
}

/** Composite id derived from the pair, so it is stable across devices. */
const noteTagId = (noteId: string, tagId: string): string =>
  `${noteId}:${tagId}`;

/** Trim and collapse inner whitespace. Case is kept for display. */
function normalizeTagName(name: string): string {
  return name.trim().replace(/\s+/gu, ' ');
}

export function listTags(db: DatabaseSync): Tag[] {
  const rows = db
    .prepare(
      `SELECT id, name, created_at, updated_at
       FROM tags WHERE deleted_at IS NULL
       ORDER BY name COLLATE NOCASE`,
    )
    .all() as unknown as TagRow[];
  return rows.map(toTag);
}

export function getTag(db: DatabaseSync, id: string): Tag | null {
  const row = db
    .prepare(
      `SELECT id, name, created_at, updated_at
       FROM tags WHERE id = ? AND deleted_at IS NULL`,
    )
    .get(id) as unknown as TagRow | undefined;
  return row ? toTag(row) : null;
}

/**
 * Create a tag, or return the existing one when a tag with the same name
 * (case-insensitive) is already active. Never raises a duplicate error.
 */
export function createTag(db: DatabaseSync, name: string): Tag {
  const normalized = normalizeTagName(name);
  if (!normalized) throw new Error('tag name must not be empty');

  const existing = db
    .prepare(
      `SELECT id, name, created_at, updated_at
       FROM tags WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL
       ORDER BY created_at LIMIT 1`,
    )
    .get(normalized) as unknown as TagRow | undefined;
  if (existing) return toTag(existing);

  const id = newId();
  const timestamp = now();
  db.prepare(
    `INSERT INTO tags (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
  ).run(id, normalized, timestamp, timestamp);
  enqueueChange(db, 'tag', id);
  return { id, name: normalized, createdAt: timestamp, updatedAt: timestamp };
}

/**
 * Rename a tag. Returns null when the tag is gone (or soft-deleted) and also
 * when another live tag already uses the name, so the UI can refuse the edit
 * instead of silently creating two tags that differ only by id.
 */
export function renameTag(
  db: DatabaseSync,
  id: string,
  name: string,
): Tag | null {
  const normalized = normalizeTagName(name);
  if (!normalized) throw new Error('tag name must not be empty');

  const conflict = db
    .prepare(
      `SELECT id FROM tags
       WHERE name = ? COLLATE NOCASE AND deleted_at IS NULL AND id != ?
       LIMIT 1`,
    )
    .get(normalized, id) as unknown as { id: string } | undefined;
  if (conflict) return null;

  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE tags SET name = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .run(normalized, timestamp, id);
  if (result.changes === 0) return null;
  enqueueChange(db, 'tag', id);
  return getTag(db, id);
}

/**
 * Soft-delete a tag and detach it from every note (notes themselves survive).
 * Both the tag and each detached link are tombstoned so the change propagates.
 */
export function deleteTag(db: DatabaseSync, id: string): void {
  const timestamp = now();
  const result = db
    .prepare(
      `UPDATE tags SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL`,
    )
    .run(timestamp, timestamp, id);
  if (result.changes === 0) return;
  enqueueChange(db, 'tag', id);

  const links = db
    .prepare(`SELECT id FROM note_tags WHERE tag_id = ? AND deleted_at IS NULL`)
    .all(id) as unknown as { id: string }[];
  for (const link of links) {
    db.prepare(
      `UPDATE note_tags SET deleted_at = ?, updated_at = ? WHERE id = ?`,
    ).run(timestamp, timestamp, link.id);
    enqueueChange(db, 'note_tag', link.id);
  }
}

/** Active tags assigned to `noteId`, ordered by name (case-insensitive). */
export function getNoteTags(db: DatabaseSync, noteId: string): Tag[] {
  const rows = db
    .prepare(
      `SELECT t.id, t.name, t.created_at, t.updated_at
       FROM tags t
       JOIN note_tags nt ON nt.tag_id = t.id
       WHERE nt.note_id = ? AND nt.deleted_at IS NULL AND t.deleted_at IS NULL
       ORDER BY t.name COLLATE NOCASE`,
    )
    .all(noteId) as unknown as TagRow[];
  return rows.map(toTag);
}

/**
 * Replace the tag set of a note. Adds the missing links and tombstones the
 * removed ones; unknown or already-deleted tag ids are ignored.
 * Returns the resulting tag set.
 */
export function setNoteTags(
  db: DatabaseSync,
  noteId: string,
  tagIds: string[],
): Tag[] {
  const timestamp = now();
  const wanted = new Set<string>();
  for (const tagId of tagIds) {
    if (getTag(db, tagId)) wanted.add(tagId);
  }

  const current = db
    .prepare(
      `SELECT id, note_id, tag_id, created_at, updated_at
       FROM note_tags WHERE note_id = ? AND deleted_at IS NULL`,
    )
    .all(noteId) as unknown as NoteTagRow[];

  for (const row of current) {
    if (wanted.has(row.tag_id)) continue;
    db.prepare(
      `UPDATE note_tags SET deleted_at = ?, updated_at = ? WHERE id = ?`,
    ).run(timestamp, timestamp, row.id);
    enqueueChange(db, 'note_tag', row.id);
  }

  const active = new Set(current.map((row) => row.tag_id));
  for (const tagId of wanted) {
    if (active.has(tagId)) continue;
    const id = noteTagId(noteId, tagId);
    db.prepare(
      `INSERT INTO note_tags (id, note_id, tag_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         deleted_at = NULL, updated_at = excluded.updated_at`,
    ).run(id, noteId, tagId, timestamp, timestamp);
    enqueueChange(db, 'note_tag', id);
  }

  return getNoteTags(db, noteId);
}

/** Notes carrying any of `tagIds` (OR semantics). Empty input yields none. */
export function listNotesByTag(db: DatabaseSync, tagIds: string[]): Note[] {
  const ids = [...new Set(tagIds)];
  if (ids.length === 0) return [];

  const placeholders = ids.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT DISTINCT n.id, n.folder_id, n.title, n.content,
              n.created_at, n.updated_at
       FROM notes n
       JOIN note_tags nt ON nt.note_id = n.id AND nt.deleted_at IS NULL
       WHERE nt.tag_id IN (${placeholders}) AND n.deleted_at IS NULL
       ORDER BY n.title COLLATE NOCASE`,
    )
    .all(...ids) as unknown as NoteRow[];
  return rows.map(toNote);
}
