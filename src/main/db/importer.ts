import * as fs from 'fs/promises';
import { join, relative } from 'path';
import { getDb } from './client';
import { foldersTable, notesTable } from './schema';

const EXCLUDED_DIRS = new Set(['node_modules', '.vscode', '.git']);
const DAILY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface FolderEntry {
  path: string;
  name: string;
  parentPath: string | null;
  mtime: number;
}

interface NoteEntry {
  filePath: string;
  folderPath: string;
  title: string;
  mtime: number;
  dailyDate: string | null;
}

export interface ImportResult {
  folders: number;
  notes: number;
}

async function scanDirectory(
  dirPath: string,
  rootPath: string,
  folders: FolderEntry[],
  notes: NoteEntry[],
): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (EXCLUDED_DIRS.has(entry.name)) continue;
    const fullPath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      folders.push({
        path: fullPath,
        name: entry.name,
        parentPath: dirPath === rootPath ? null : dirPath,
        mtime: 0,
      });
      await scanDirectory(fullPath, rootPath, folders, notes);
    } else if (entry.name.endsWith('.md')) {
      const parentPath = dirPath === rootPath ? '' : dirPath;
      let stat;
      try {
        stat = await fs.stat(fullPath);
      } catch {
        continue;
      }
      const title = entry.name.replace(/\.md$/, '');
      const isDaily =
        relative(rootPath, dirPath).split(/[\\/]/).pop() === 'daily';
      notes.push({
        filePath: fullPath,
        folderPath: parentPath,
        title,
        mtime: stat.mtimeMs,
        dailyDate: isDaily && DAILY_DATE_PATTERN.test(title) ? title : null,
      });
    }
  }
}

export async function importFilesFromFolder(
  rootPath: string,
): Promise<ImportResult> {
  let rootStat;
  try {
    rootStat = await fs.stat(rootPath);
  } catch {
    throw new Error(`notes folder not found: ${rootPath}`);
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`notes folder is not a directory: ${rootPath}`);
  }

  const folders: FolderEntry[] = [];
  const notes: NoteEntry[] = [];
  await scanDirectory(rootPath, rootPath, folders, notes);

  const folderIds = new Map<string, number>();
  const db = getDb();

  let folderCount = 0;
  let noteCount = 0;

  await db.transaction(async (tx) => {
    folders.sort((a, b) => a.path.split('/').length - b.path.split('/').length);

    for (const folder of folders) {
      const rows = await tx
        .insert(foldersTable)
        .values({
          name: folder.name,
          parentId:
            folder.parentPath == null
              ? null
              : (folderIds.get(folder.parentPath) ?? null),
          createdAt: folder.mtime || Date.now(),
          updatedAt: folder.mtime || Date.now(),
        })
        .returning({ id: foldersTable.id });
      folderIds.set(folder.path, rows[0].id);
      folderCount += 1;
    }

    for (const note of notes) {
      await tx.insert(notesTable).values({
        title: note.title,
        folderId: note.folderPath
          ? (folderIds.get(note.folderPath) ?? null)
          : null,
        content: await fs.readFile(note.filePath, 'utf-8'),
        dailyDate: note.dailyDate,
        createdAt: note.mtime || Date.now(),
        updatedAt: note.mtime || Date.now(),
      });
      noteCount += 1;
    }
  });

  return { folders: folderCount, notes: noteCount };
}

export async function hasAnyContent(): Promise<boolean> {
  const db = getDb();
  const folderRow = await db
    .select({ id: foldersTable.id })
    .from(foldersTable)
    .limit(1);
  if (folderRow.length > 0) return true;
  const noteRow = await db
    .select({ id: notesTable.id })
    .from(notesTable)
    .limit(1);
  return noteRow.length > 0;
}
