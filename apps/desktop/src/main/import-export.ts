import * as fs from 'node:fs/promises';
import { basename, dirname, join, sep } from 'node:path';

import type { DatabaseSync } from 'node:sqlite';

import {
  createFolder,
  createNote,
  listFolders,
  listNotes,
} from './db/repositories';
import type { Folder } from './db/repositories';

export interface ImportSummary {
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
}

export interface ExportSummary {
  exported: number;
  skipped: number;
  errors: string[];
}

const EXCLUDED_DIRS = new Set(['.git', 'node_modules', '.DS_Store']);

async function collectMarkdownFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      out.push(...(await collectMarkdownFiles(join(dir, entry.name))));
    } else if (entry.name.toLowerCase().endsWith('.md')) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

function findByTitle(
  db: DatabaseSync,
  folderId: string | null,
  title: string,
): boolean {
  const row = db
    .prepare(
      `SELECT id FROM notes
       WHERE deleted_at IS NULL AND folder_id IS ? AND title = ?
       LIMIT 1`,
    )
    .get(folderId, title) as { id: string } | undefined;
  return Boolean(row);
}

/** Create (or reuse) the folder chain for a relative directory; returns leaf id or null for root. */
function mirrorFolders(db: DatabaseSync, relDir: string): string | null {
  if (!relDir || relDir === '.') return null;
  const segments = relDir.split(sep).filter((s) => s.length > 0);
  let parentId: string | null = null;
  for (const segment of segments) {
    const existing = listFolders(db).find(
      (f) => f.parentId === parentId && f.name === segment,
    );
    parentId = existing
      ? existing.id
      : createFolder(db, { name: segment, parentId }).id;
  }
  return parentId;
}

/**
 * Recursively import all `.md` files under `rootDir` into the database.
 * Notes that already exist in the same folder (same title) are skipped.
 */
export async function importMarkdownDirectory(
  db: DatabaseSync,
  rootDir: string,
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    imported: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };
  const files = await collectMarkdownFiles(rootDir);

  for (const filePath of files) {
    try {
      const rel = filePath.slice(rootDir.length).replace(/^[\\/]/, '');
      const relDir = dirname(rel);
      const folderId = mirrorFolders(db, relDir);
      const title = basename(filePath, '.md');
      if (findByTitle(db, folderId, title)) {
        summary.skipped += 1;
        continue;
      }
      const content = await fs.readFile(filePath, 'utf-8');
      createNote(db, { title, folderId, content });
      summary.imported += 1;
    } catch (error) {
      summary.failed += 1;
      summary.errors.push(`${filePath}: ${String(error)}`);
    }
  }
  return summary;
}

function folderPathOf(folders: Folder[], folderId: string | null): string {
  if (!folderId) return '';
  const byId = new Map(folders.map((f) => [f.id, f]));
  const segments: string[] = [];
  let cursor: Folder | undefined = byId.get(folderId);
  while (cursor) {
    segments.unshift(cursor.name);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return segments.join(sep);
}

/** Export all notes as `.md` files under `destDir`, mirroring the folder tree. */
export async function exportMarkdownDirectory(
  db: DatabaseSync,
  destDir: string,
): Promise<ExportSummary> {
  const summary: ExportSummary = { exported: 0, skipped: 0, errors: [] };
  const folders = listFolders(db);
  const notes = listNotes(db);

  for (const note of notes) {
    try {
      const relDir = folderPathOf(folders, note.folderId);
      const safeTitle =
        note.title.trim().replace(/[/\\:*?"<>|]/g, '-') || 'untitled';
      const targetDir = join(destDir, relDir);
      await fs.mkdir(targetDir, { recursive: true });
      const filePath = join(targetDir, `${safeTitle}.md`);
      await fs.access(filePath).then(
        () => {
          summary.skipped += 1;
        },
        async () => {
          const content = note.content.endsWith('\n')
            ? note.content
            : `${note.content}\n`;
          await fs.writeFile(filePath, content, 'utf-8');
          summary.exported += 1;
        },
      );
    } catch (error) {
      summary.errors.push(`${note.title}: ${String(error)}`);
    }
  }
  return summary;
}
