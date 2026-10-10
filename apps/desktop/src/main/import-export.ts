import * as fs from 'node:fs/promises';
import { join, sep } from 'node:path';

import type { DatabaseSync } from 'node:sqlite';

import { listFolders, listNotes } from './db/repositories';
import type { Folder } from './db/repositories';

export interface ExportSummary {
  exported: number;
  skipped: number;
  errors: string[];
}

/**
 * Export all notes as `.md` files under `destDir`, mirroring the folder tree.
 */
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
