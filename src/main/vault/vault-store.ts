/**
 * Pure-filesystem vault store for markdown notes.
 *
 * The vault root is an arbitrary user-chosen folder; every `.md` file under
 * it is one note. This module has no SQLite/IPC dependency — it only scans,
 * reads, writes, moves and deletes files.
 *
 * Conventions:
 *
 * - Relative paths exchanged with callers are POSIX-style (`/`) on every
 *   platform; native separators are converted internally via `path.sep`.
 * - `scanVault` walks recursively, skipping `EXCLUDED_DIRS`, dot-directories,
 *   dotfiles and non-`.md` files (matched case-insensitively). Symlinks are
 *   not followed. Results are lexicographically sorted relative paths; an
 *   empty or missing vault scans as `[]`.
 * - `resolveWithinVault` is the path-safety gate: it rejects empty paths,
 *   `..` segments, absolute paths, and anything resolving outside the root,
 *   throwing a clear `Error`.
 * - `writeVaultFile` is atomic: content is serialized with
 *   `serializeFrontmatter`, written as UTF-8 (no BOM) to a temp file in the
 *   same directory, then renamed over the target. Parent directories are
 *   created. Title→filename normalization belongs to the caller; this
 *   function writes exactly `relPath`.
 * - `readVaultFile` never repairs or rewrites: a missing file or malformed
 *   frontmatter yields `{ ok: false, reason }` and the bytes on disk stay
 *   untouched (a leading UTF-8 BOM is handled by the frontmatter layer).
 * - `deleteVaultFile` treats an already-missing file as success, so external
 *   edits racing the app do not throw.
 */

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

import {
  parseFrontmatter,
  serializeFrontmatter,
  type FrontmatterData,
} from './frontmatter';

/** Directory names never walked while scanning the vault. */
export const EXCLUDED_DIRS: ReadonlySet<string> = new Set([
  '.git',
  'node_modules',
  '.DS_Store',
]);

const INVALID_TITLE_CHARS = /[/\\:*?"<>|]/g;
const MD_SUFFIX = '.md';

/** A successful read: parsed frontmatter (or `present: false`) plus mtime. */
export interface VaultFileRead {
  ok: true;
  present: boolean;
  data: FrontmatterData;
  body: string;
  mtimeMs: number;
}

/** A read that did not yield a note: missing file or malformed frontmatter. */
export interface VaultFileError {
  ok: false;
  reason: string;
}

/**
 * Sanitize a note title into a safe filename stem: characters invalid on
 * common filesystems (`[/\\:*?"<>|]`) become `-`, whitespace is trimmed, and
 * an empty result falls back to `untitled`. Japanese and other unicode
 * titles pass through unchanged; titles are never truncated.
 */
export function sanitizeFileName(title: string): string {
  return title.trim().replace(INVALID_TITLE_CHARS, '-') || 'untitled';
}

/** Note title → vault filename (`sanitizeFileName` + `.md`). */
export function fileNameFromTitle(title: string): string {
  return `${sanitizeFileName(title)}${MD_SUFFIX}`;
}

/** Vault filename → note title: strips a trailing `.md` of any case. */
export function titleFromFileName(fileName: string): string {
  return fileName.toLowerCase().endsWith(MD_SUFFIX)
    ? fileName.slice(0, -MD_SUFFIX.length)
    : fileName;
}

/** Daily note path for the local calendar day: `daily/YYYY-MM-DD.md`. */
export function dailyRelPath(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `daily/${year}-${month}-${day}.md`;
}

/**
 * Resolve `relPath` (POSIX, relative to the vault root) to an absolute path.
 *
 * Rejects empty paths, `..` segments, absolute paths, and any resolution
 * that lands outside `root`.
 *
 * @throws {Error} when the path is not safely inside the vault.
 */
export function resolveWithinVault(root: string, relPath: string): string {
  if (relPath === '') {
    throw new Error('vault path must not be empty');
  }
  if (path.isAbsolute(relPath)) {
    throw new Error(`vault path must be relative, got absolute: ${relPath}`);
  }
  if (relPath.split('/').includes('..')) {
    throw new Error(`vault path must not contain "..": ${relPath}`);
  }

  const rootAbs = path.resolve(root);
  const resolved = path.resolve(rootAbs, relPath);
  const boundary = rootAbs.endsWith(path.sep)
    ? rootAbs
    : `${rootAbs}${path.sep}`;
  if (resolved !== rootAbs && !resolved.startsWith(boundary)) {
    throw new Error(`vault path escapes the vault root: ${relPath}`);
  }
  return resolved;
}

/**
 * Recursively collect `.md` files under `root` as lexicographically sorted
 * POSIX relative paths. `EXCLUDED_DIRS`, dot-directories, dotfiles and
 * non-`.md` files (matched case-insensitively) are skipped; symlinks are not
 * followed. An empty or nonexistent vault scans as `[]`.
 */
export async function scanVault(root: string): Promise<string[]> {
  const rootAbs = path.resolve(root);
  const found: string[] = [];
  await walkVault(rootAbs, rootAbs, found);
  return found.sort();
}

async function walkVault(
  rootAbs: string,
  dir: string,
  out: string[],
): Promise<void> {
  const entries = await fs
    .readdir(dir, { withFileTypes: true })
    .catch((error: NodeJS.ErrnoException) => {
      // A vault (or subfolder) that does not exist scans as empty.
      if (error.code === 'ENOENT') return null;
      throw error;
    });
  if (entries === null) return;

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
      await walkVault(rootAbs, path.join(dir, entry.name), out);
    } else if (
      entry.isFile() &&
      !entry.name.startsWith('.') &&
      entry.name.toLowerCase().endsWith(MD_SUFFIX)
    ) {
      out.push(toRelativePosix(rootAbs, path.join(dir, entry.name)));
    }
  }
}

/** Absolute path → POSIX relative path from the vault root. */
function toRelativePosix(rootAbs: string, absPath: string): string {
  return path.relative(rootAbs, absPath).split(path.sep).join('/');
}

/**
 * Read a vault file as UTF-8. Returns `{ ok: false, reason }` for a missing
 * file or malformed frontmatter — the file on disk is never repaired or
 * rewritten. A leading UTF-8 BOM is handled by the frontmatter layer.
 */
export async function readVaultFile(
  root: string,
  relPath: string,
): Promise<VaultFileRead | VaultFileError> {
  const target = resolveWithinVault(root, relPath);

  let mtimeMs: number;
  let text: string;
  try {
    // Stat before reading so a cached mtime can only lag behind the content,
    // never record a newer mtime than what was actually read.
    mtimeMs = (await fs.stat(target)).mtimeMs;
    text = await fs.readFile(target, 'utf-8');
  } catch (error) {
    return { ok: false, reason: describeFsError(relPath, error) };
  }

  const parsed = parseFrontmatter(text);
  if (!parsed.ok) {
    return { ok: false, reason: `${relPath}: ${parsed.reason}` };
  }

  return {
    ok: true,
    present: parsed.present,
    data: parsed.data,
    body: parsed.body,
    mtimeMs,
  };
}

/**
 * Atomically write a vault file: serialize with `serializeFrontmatter`,
 * write UTF-8 (no BOM) to a temp file in the same directory, then rename it
 * over the target. Parent directories are created; `relPath` is written
 * exactly as given (title→filename normalization is the caller's job).
 */
export async function writeVaultFile(
  root: string,
  relPath: string,
  data: FrontmatterData,
  body: string,
): Promise<void> {
  const target = resolveWithinVault(root, relPath);
  const dir = path.dirname(target);
  await fs.mkdir(dir, { recursive: true });

  const content = serializeFrontmatter(data, body);
  const temp = path.join(dir, `.${path.basename(target)}.${randomUUID()}.tmp`);
  try {
    await fs.writeFile(temp, content, 'utf-8');
    await fs.rename(temp, target);
  } catch (error) {
    await fs.rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

/** Move/rename a vault file, creating the destination directory. */
export async function moveVaultFile(
  root: string,
  fromRel: string,
  toRel: string,
): Promise<void> {
  const from = resolveWithinVault(root, fromRel);
  const to = resolveWithinVault(root, toRel);
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.rename(from, to);
}

/**
 * Delete a vault file. A file that is already gone (deleted externally or
 * never existed) is not an error.
 */
export async function deleteVaultFile(
  root: string,
  relPath: string,
): Promise<void> {
  const target = resolveWithinVault(root, relPath);
  try {
    await fs.unlink(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
}

/**
 * Pick a free relative path for `title` inside `dirRel` (`''` or `'.'` is
 * the vault root): when the case-insensitive `<dir>/<title>.md` candidate is
 * already taken, append ` (2)`, ` (3)`, … before the extension.
 */
export function uniqueRelPath(
  dirRel: string,
  title: string,
  taken: Iterable<string>,
): string {
  const dir = dirRel === '.' ? '' : dirRel.replace(/\/+$/, '');
  const takenSet = new Set(
    Array.from(taken, (relPath) => relPath.toLowerCase()),
  );
  const join = (name: string) => (dir === '' ? name : `${dir}/${name}`);

  const stem = sanitizeFileName(title);
  let candidate = `${stem}${MD_SUFFIX}`;
  let counter = 2;
  while (takenSet.has(join(candidate).toLowerCase())) {
    candidate = `${stem} (${counter})${MD_SUFFIX}`;
    counter += 1;
  }
  return join(candidate);
}

function describeFsError(relPath: string, error: unknown): string {
  if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
    return `file not found: ${relPath}`;
  }
  const message = error instanceof Error ? error.message : String(error);
  return `${relPath}: ${message}`;
}
