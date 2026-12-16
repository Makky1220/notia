import type { DatabaseSync } from 'node:sqlite';

import type { TagFilterMode } from '#shared/tag-meta';

import { mergeSettings, type AppSettings } from './settings-model';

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

/** Local (device-only) settings row key. */
export const LOCAL_USER_ID = 'local';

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

const now = (): number => Date.now();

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

/** ノート id と、そのノートを支える vault 内ファイルの相対パス。 */
export interface NotePath {
  id: string;
  relPath: string;
}

/**
 * ゴミ箱に無いノートの `id` → `rel_path` 一覧。
 * サイドバーからのドラッグで絶対パスを渡すために使う。
 */
export function listNotePaths(db: DatabaseSync): NotePath[] {
  return db
    .prepare(
      `SELECT id, rel_path AS relPath
         FROM notes
        WHERE deleted_at IS NULL AND rel_path IS NOT NULL
        ORDER BY id`,
    )
    .all() as unknown as NotePath[];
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

// ---------------------------------------------------------------------------
// Daily notes (folder "daily" at root, notes titled YYYY-MM-DD)
// ---------------------------------------------------------------------------

const DAILY_FOLDER_NAME = 'daily';
const DAILY_TITLE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
    Array.from(ftsQuery).length >= 3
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

/** セクション単位の部分更新を、現在値との深いマージにする。 */
function mergeSection<T>(current: T, partial: unknown): T {
  if (
    typeof partial !== 'object' ||
    partial === null ||
    Array.isArray(partial)
  ) {
    return current;
  }
  return { ...current, ...(partial as Record<string, unknown>) } as T;
}

export function storeSettings(
  db: DatabaseSync,
  partial: Record<string, unknown>,
): AppSettings {
  const current = getStoredSettings(db);
  // 各セクションを deep merge する。浅マージ（`{ ...current, ...partial }`）だと
  // `{ editor: { vimMode } }` のような部分更新で兄弟の `livePreview` が既定値へ
  // 戻ってしまう。配列やスカラー（keymap / disabledPlugins / themeId）は置換のまま。
  const next = mergeSettings({
    ...current,
    ...partial,
    fontSettings: mergeSection(current.fontSettings, partial.fontSettings),
    trash: mergeSection(current.trash, partial.trash),
    vault: mergeSection(current.vault, partial.vault),
    appearance: mergeSection(current.appearance, partial.appearance),
    editor: mergeSection(current.editor, partial.editor),
    graph: mergeSection(current.graph, partial.graph),
  });
  const timestamp = now();
  db.prepare(
    `INSERT INTO settings (user_id, data, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(LOCAL_USER_ID, JSON.stringify(next), timestamp);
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

/** A tag plus the aggregate counts the tag sidebar shows. */
export interface TagWithCounts extends Tag {
  /** Live (non-trashed, non-purged) notes carrying this tag. */
  noteCount: number;
  /** Most recent `updated_at` among those notes, or `null` for 0 notes. */
  lastUsedAt: number | null;
}

interface TagCountRow extends TagRow {
  note_count: number;
  last_used_at: number | null;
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

/**
 * Active tags with a note count and the most recent use. Trashed and purged
 * notes are excluded, so the badge always matches what the user can open.
 */
export function listTagsWithCounts(db: DatabaseSync): TagWithCounts[] {
  const rows = db
    .prepare(
      `SELECT t.id, t.name, t.created_at, t.updated_at,
              COUNT(DISTINCT n.id) AS note_count,
              MAX(n.updated_at) AS last_used_at
       FROM tags t
       LEFT JOIN note_tags nt
         ON nt.tag_id = t.id AND nt.deleted_at IS NULL
       LEFT JOIN notes n
         ON n.id = nt.note_id
        AND n.deleted_at IS NULL
        AND n.purged_at IS NULL
       WHERE t.deleted_at IS NULL
       GROUP BY t.id
       ORDER BY t.name COLLATE NOCASE`,
    )
    .all() as unknown as TagCountRow[];
  return rows.map((row) => ({
    ...toTag(row),
    noteCount: row.note_count,
    lastUsedAt: row.last_used_at,
  }));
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
 * Notes carrying tags. `any` keeps notes that carry at least one selected tag
 * (OR); `all` keeps only notes carrying every selected tag (AND). Empty input
 * yields none.
 */
export function listNotesByTag(
  db: DatabaseSync,
  tagIds: string[],
  mode: TagFilterMode = 'any',
): Note[] {
  const ids = [...new Set(tagIds)];
  if (ids.length === 0) return [];

  const placeholders = ids.map(() => '?').join(', ');
  const rows =
    mode === 'all'
      ? (db
          .prepare(
            `SELECT n.id, n.folder_id, n.title, n.content,
                    n.created_at, n.updated_at
             FROM notes n
             JOIN note_tags nt ON nt.note_id = n.id AND nt.deleted_at IS NULL
             WHERE nt.tag_id IN (${placeholders})
               AND n.deleted_at IS NULL
               AND n.purged_at IS NULL
             GROUP BY n.id
             HAVING COUNT(DISTINCT nt.tag_id) = ?
             ORDER BY n.title COLLATE NOCASE`,
          )
          .all(...ids, ids.length) as unknown as NoteRow[])
      : (db
          .prepare(
            `SELECT DISTINCT n.id, n.folder_id, n.title, n.content,
                    n.created_at, n.updated_at
             FROM notes n
             JOIN note_tags nt ON nt.note_id = n.id AND nt.deleted_at IS NULL
             WHERE nt.tag_id IN (${placeholders})
               AND n.deleted_at IS NULL
               AND n.purged_at IS NULL
             ORDER BY n.title COLLATE NOCASE`,
          )
          .all(...ids) as unknown as NoteRow[]);
  return rows.map(toNote);
}

/** Live notes that carry no active tag at all, newest title order. */
export function listUntaggedNotes(db: DatabaseSync): Note[] {
  const rows = db
    .prepare(
      `SELECT n.id, n.folder_id, n.title, n.content,
              n.created_at, n.updated_at
       FROM notes n
       WHERE n.deleted_at IS NULL
         AND n.purged_at IS NULL
         AND NOT EXISTS (
           SELECT 1
           FROM note_tags nt
           JOIN tags t ON t.id = nt.tag_id
           WHERE nt.note_id = n.id
             AND nt.deleted_at IS NULL
             AND t.deleted_at IS NULL
         )
       ORDER BY n.title COLLATE NOCASE`,
    )
    .all() as unknown as NoteRow[];
  return rows.map(toNote);
}
