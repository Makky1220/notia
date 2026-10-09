/**
 * Import an external markdown directory into a file vault.
 *
 * `importMarkdownIntoVault` mirrors the source directory tree into the vault as
 * folders (through `vault-repository.createFolder`, so ids and `.gitkeep`
 * markers match a normal folder creation) and writes each `.md` file as a note
 * (through `vault-repository.createNote`). It is the vault-era replacement for
 * `import-export.ts#importMarkdownDirectory`.
 *
 * Pinned semantics:
 *
 * - Files are collected recursively; `.git`, `node_modules` and `.DS_Store`
 *   are skipped, matching the legacy import.
 * - A source file whose title already exists in the target folder is skipped.
 * - A source file whose frontmatter parses keeps its `id` (the created note is
 *   re-keyed onto it so the row is stable across re-imports) and its `tags`
 *   (applied through `vault-repository.setNoteTags`); its frontmatter is
 *   otherwise replaced by the vault's own. A parseable file without an `id`
 *   keeps its body/tags and gets a generated id.
 * - A file whose frontmatter does not parse is imported verbatim as the body
 *   with no tags — its bytes are never dropped.
 * - Per-file failures are collected in `errors` and counted in `failed`; a bad
 *   file never aborts the rest of the import.
 */

import * as fs from 'node:fs/promises';
import { basename, dirname, join, sep } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

import { listFolders } from '../db/repositories';
import { parseFrontmatter } from './frontmatter';
import { createFolder, createNote, setNoteTags } from './vault-repository';
import { readVaultFile, writeVaultFile } from './vault-store';

export interface VaultImportSummary {
  imported: number;
  skipped: number;
  failed: number;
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
    .get(folderId, title);
  return row !== undefined;
}

function noteIdExists(db: DatabaseSync, id: string): boolean {
  const row = db.prepare('SELECT id FROM notes WHERE id = ? LIMIT 1').get(id);
  return row !== undefined;
}

/**
 * Create (or reuse) the folder chain for a source-relative directory and
 * return the leaf folder id (`null` at the vault root). Existing folders are
 * matched by name under their parent id so repeated imports do not duplicate.
 */
async function mirrorFolders(
  db: DatabaseSync,
  root: string,
  relDir: string,
): Promise<string | null> {
  if (!relDir || relDir === '.') return null;
  const segments = relDir.split(sep).filter((segment) => segment.length > 0);
  let parentId: string | null = null;
  for (const segment of segments) {
    const existing = listFolders(db).find(
      (folder) => folder.parentId === parentId && folder.name === segment,
    );
    parentId = existing
      ? existing.id
      : (await createFolder(db, root, { name: segment, parentId })).id;
  }
  return parentId;
}

/** Trimmed, non-empty tag names from a parsed frontmatter `tags` value. */
function tagNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const names: string[] = [];
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const name = value.trim();
    if (name !== '') names.push(name);
  }
  return names;
}

/** A parsed frontmatter `id`, or `null` when missing/blank. */
function frontmatterId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.trim();
  return id === '' ? null : id;
}

/**
 * Re-key the note created under `fromId` onto its source frontmatter `toId`:
 * rewrite the file's frontmatter id and move the index row's primary key. The
 * caller guarantees `toId` is not already indexed.
 */
async function adoptSourceId(
  db: DatabaseSync,
  root: string,
  fromId: string,
  toId: string,
): Promise<void> {
  const row = db
    .prepare('SELECT rel_path FROM notes WHERE id = ?')
    .get(fromId) as { rel_path: string | null } | undefined;
  if (row === undefined || row.rel_path === null) {
    throw new Error(`created note ${fromId} has no rel_path`);
  }
  const read = await readVaultFile(root, row.rel_path);
  if (!read.ok) throw new Error(read.reason);
  await writeVaultFile(
    root,
    row.rel_path,
    { ...read.data, id: toId },
    read.body,
  );
  db.prepare('UPDATE notes SET id = ? WHERE id = ?').run(toId, fromId);
}

/**
 * Recursively import all `.md` files under `srcDir` into the vault at `root`.
 * Notes whose title already exists in the same target folder, or whose source
 * frontmatter `id` is already indexed, are skipped.
 */
export async function importMarkdownIntoVault(
  db: DatabaseSync,
  root: string,
  srcDir: string,
): Promise<VaultImportSummary> {
  const summary: VaultImportSummary = {
    imported: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };
  const files = await collectMarkdownFiles(srcDir);

  for (const filePath of files) {
    try {
      const rel = filePath.slice(srcDir.length).replace(/^[\\/]/, '');
      const relDir = dirname(rel);
      const folderId = await mirrorFolders(db, root, relDir);
      const title = basename(filePath, '.md');
      if (findByTitle(db, folderId, title)) {
        summary.skipped += 1;
        continue;
      }

      const text = await fs.readFile(filePath, 'utf-8');
      const parsed = parseFrontmatter(text);
      const body = parsed.ok ? parsed.body : text;
      const tags = parsed.ok ? tagNames(parsed.data.tags) : [];
      const sourceId = parsed.ok ? frontmatterId(parsed.data.id) : null;

      if (sourceId !== null && noteIdExists(db, sourceId)) {
        // Stable identity: this file is already indexed.
        summary.skipped += 1;
        continue;
      }

      let note = await createNote(db, root, {
        title,
        folderId,
        content: body,
      });
      if (sourceId !== null) {
        await adoptSourceId(db, root, note.id, sourceId);
        note = { ...note, id: sourceId };
      }
      if (tags.length > 0) {
        await setNoteTags(db, root, note.id, tags);
      }
      summary.imported += 1;
    } catch (error) {
      summary.failed += 1;
      summary.errors.push(`${filePath}: ${String(error)}`);
    }
  }
  return summary;
}
