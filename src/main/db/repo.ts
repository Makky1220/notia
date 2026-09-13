import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import { getDb } from './client';
import { foldersTable, notesTable } from './schema';

export interface TreeNode {
  id: number;
  name: string;
  type: 'folder' | 'file';
  children?: TreeNode[];
}

export interface DailyNote {
  date: string;
  noteId: number;
}

const DAILY_FOLDER_NAME = 'daily';
const DAILY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function now(): number {
  return Date.now();
}

function toFileNode(note: { id: number; title: string }): TreeNode {
  return { id: note.id, name: note.title, type: 'file' };
}

function toFolderNode(folder: { id: number; name: string }): TreeNode {
  return { id: folder.id, name: folder.name, type: 'folder', children: [] };
}

function sortNodes(nodes: TreeNode[]): void {
  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const node of nodes) {
    if (node.children) sortNodes(node.children);
  }
}

export async function createFolder(
  name: string,
  parentId: number | null,
): Promise<TreeNode> {
  const rows = await getDb()
    .insert(foldersTable)
    .values({ name, parentId, createdAt: now(), updatedAt: now() })
    .returning();
  return toFolderNode(rows[0]);
}

export async function renameFolder(id: number, name: string): Promise<void> {
  await getDb()
    .update(foldersTable)
    .set({ name, updatedAt: now() })
    .where(eq(foldersTable.id, id));
}

export async function deleteFolder(id: number): Promise<void> {
  await getDb().delete(foldersTable).where(eq(foldersTable.id, id));
}

export async function createNote(
  title: string,
  folderId: number | null,
): Promise<TreeNode> {
  const rows = await getDb()
    .insert(notesTable)
    .values({
      title,
      folderId,
      content: '',
      createdAt: now(),
      updatedAt: now(),
    })
    .returning();
  return toFileNode(rows[0]);
}

export async function readNoteContent(id: number): Promise<string> {
  const rows = await getDb()
    .select({ content: notesTable.content })
    .from(notesTable)
    .where(eq(notesTable.id, id))
    .limit(1);
  return rows[0]?.content ?? '';
}

export async function saveNoteContent(
  id: number,
  content: string,
): Promise<void> {
  await getDb()
    .update(notesTable)
    .set({ content, updatedAt: now() })
    .where(eq(notesTable.id, id));
}

export async function renameNote(id: number, title: string): Promise<void> {
  await getDb()
    .update(notesTable)
    .set({ title, updatedAt: now() })
    .where(eq(notesTable.id, id));
}

export async function deleteNote(id: number): Promise<void> {
  await getDb().delete(notesTable).where(eq(notesTable.id, id));
}

export async function readTree(): Promise<TreeNode[]> {
  const db = getDb();
  const [folders, notes] = await Promise.all([
    db.select().from(foldersTable),
    db.select().from(notesTable),
  ]);

  const folderById = new Map<number, TreeNode>();
  for (const folder of folders) {
    folderById.set(folder.id, toFolderNode(folder));
  }

  const rootNodes: TreeNode[] = [];
  for (const folder of folders) {
    const node = folderById.get(folder.id)!;
    const parent =
      folder.parentId == null ? null : folderById.get(folder.parentId);
    parent?.children?.push(node);
    if (parent == null) rootNodes.push(node);
  }

  for (const note of notes) {
    if (note.folderId == null) continue;
    folderById.get(note.folderId)?.children?.push(toFileNode(note));
  }

  const rootNotes = notes
    .filter((note) => note.folderId == null)
    .map((note) => toFileNode(note));

  const all = [...rootNodes, ...rootNotes];
  sortNodes(all);
  return all;
}

export async function listDailyNotes(): Promise<DailyNote[]> {
  const rows = await getDb()
    .select({ date: notesTable.dailyDate, noteId: notesTable.id })
    .from(notesTable)
    .where(isNotNull(notesTable.dailyDate))
    .orderBy(asc(notesTable.dailyDate));
  return rows
    .filter((row) => row.date && DAILY_DATE_PATTERN.test(row.date))
    .map((row) => ({ date: row.date as string, noteId: row.noteId }));
}

async function ensureDailyFolder(): Promise<number> {
  const db = getDb();
  const existing = await db
    .select({ id: foldersTable.id })
    .from(foldersTable)
    .where(
      and(
        eq(foldersTable.name, DAILY_FOLDER_NAME),
        isNull(foldersTable.parentId),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0].id;
  const created = await db
    .insert(foldersTable)
    .values({
      name: DAILY_FOLDER_NAME,
      parentId: null,
      createdAt: now(),
      updatedAt: now(),
    })
    .returning({ id: foldersTable.id });
  return created[0].id;
}

export async function createDailyNote(
  dateStr: string,
  seed: string,
): Promise<TreeNode> {
  const db = getDb();
  const existing = await db
    .select({ id: notesTable.id, title: notesTable.title })
    .from(notesTable)
    .where(eq(notesTable.dailyDate, dateStr))
    .limit(1);
  if (existing[0]) return toFileNode(existing[0]);

  const folderId = await ensureDailyFolder();
  const rows = await db
    .insert(notesTable)
    .values({
      title: dateStr,
      folderId,
      dailyDate: dateStr,
      content: seed,
      createdAt: now(),
      updatedAt: now(),
    })
    .returning({ id: notesTable.id, title: notesTable.title });
  return toFileNode(rows[0]);
}
