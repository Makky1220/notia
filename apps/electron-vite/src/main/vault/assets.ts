/**
 * Image asset storage for the vault.
 *
 * Images always live under `<vault>/assets/`, created lazily on the first
 * insertion (never pre-created with a `.gitkeep`). This module is pure
 * filesystem code — no Electron imports — so it can be unit-tested directly.
 *
 * - `attachImage` copies external files or raw bytes into `assets/` with a
 *   sanitized, case-insensitively unique name. An image that already lives
 *   inside the vault is linked instead of copied.
 * - Writes are atomic: bytes go to a `.tmp` file in `assets/`, an exclusive
 *   placeholder reserves the final name so an existing file is never
 *   overwritten, then a rename publishes the bytes.
 * - `readAsset` is the serving gate for the `note-asset:` protocol:
 *   `resolveWithinVault` blocks traversal/absolute paths, the extension must
 *   be a supported image, and `realpath` keeps symlinks inside the vault.
 */

import { randomUUID } from 'node:crypto';
import type { Stats } from 'node:fs';
import * as fs from 'node:fs/promises';
import path from 'node:path';

import {
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  extensionForMime,
  imageExtension,
  type AttachImageInput,
  type AttachImageResult,
  type ImageExtension,
} from '#shared/image';
import { resolveWithinVault } from './vault-store';

/** Vault-relative directory that holds inserted images. */
export const ASSETS_DIR = 'assets';

const MAX_STEM_LENGTH = 120;
const INVALID_NAME_CHARS: ReadonlySet<string> = new Set([
  '/',
  '\\',
  ':',
  '*',
  '?',
  '"',
  '<',
  '>',
  '|',
]);
const TRIM_NAME_EDGES = /^[.\s]+|[.\s]+$/g;
const MIB = 1024 * 1024;

/** True for characters that are invalid in file names, including controls. */
function isInvalidNameChar(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f || INVALID_NAME_CHARS.has(ch);
}

/**
 * Turn a user-supplied file name into a safe stem (no extension): only the
 * basename is kept (`\` is treated as a separator too), invalid characters
 * are replaced with `-`, leading/trailing dots and spaces are trimmed, and
 * unicode plus inner spaces survive. The result is capped at 120 characters.
 * An empty result falls back to `fallbackStem`.
 */
export function sanitizeImageName(
  name: string,
  fallbackStem = 'image',
): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const rawStem = dot > 0 ? base.slice(0, dot) : base;

  let stem = Array.from(rawStem, (ch) => (isInvalidNameChar(ch) ? '-' : ch))
    .join('')
    .replace(TRIM_NAME_EDGES, '');
  stem = Array.from(stem)
    .slice(0, MAX_STEM_LENGTH)
    .join('')
    .replace(TRIM_NAME_EDGES, '');

  return stem === '' ? fallbackStem : stem;
}

/**
 * Store an image in the vault.
 *
 * - `sourcePath` pointing inside the vault is linked (`linked: true`, no copy,
 *   `assets/` is not created).
 * - Any other `sourcePath` is copied into `assets/`.
 * - `data` (clipboard bytes) is written into `assets/`; the extension comes
 *   from `name`, else from `mime`.
 */
export async function attachImage(
  root: string,
  input: AttachImageInput,
): Promise<AttachImageResult> {
  if (input.sourcePath) {
    return attachFromSourcePath(root, input.sourcePath);
  }
  if (input.data !== undefined) {
    return attachFromData(root, input, input.data);
  }
  throw new Error('attachImage requires sourcePath or data');
}

async function attachFromSourcePath(
  root: string,
  sourcePath: string,
): Promise<AttachImageResult> {
  const sourceAbs = path.resolve(sourcePath);

  let stat: Stats;
  try {
    stat = await fs.stat(sourceAbs);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`image not found: ${sourcePath}`);
    }
    throw error;
  }
  if (!stat.isFile()) {
    throw new Error(`image is not a file: ${sourcePath}`);
  }

  const ext = imageExtension(sourceAbs);
  if (ext === null) {
    throw new Error(`unsupported image type: ${sourcePath}`);
  }
  assertWithinSizeLimit(stat.size, sourcePath);

  const realRoot = await fs.realpath(root);
  const realSource = await fs.realpath(sourceAbs);

  if (isWithin(realRoot, realSource)) {
    return {
      relPath: path.relative(realRoot, realSource).split(path.sep).join('/'),
      linked: true,
    };
  }

  return publishAsset(
    root,
    sanitizeImageName(path.basename(sourcePath), 'image'),
    ext,
    (temp) => fs.copyFile(realSource, temp),
  );
}

async function attachFromData(
  root: string,
  input: AttachImageInput,
  data: ArrayBuffer,
): Promise<AttachImageResult> {
  const name = input.name ?? '';
  const ext = imageExtension(name) ?? extensionForMime(input.mime);
  if (ext === null) {
    throw new Error(
      name === ''
        ? 'unsupported image type'
        : `unsupported image type: ${name}`,
    );
  }

  if (data.byteLength === 0) {
    throw new Error('image is empty');
  }
  assertWithinSizeLimit(data.byteLength, name === '' ? 'image' : name);

  const bytes = Buffer.from(data);
  const stem = sanitizeImageName(name, 'pasted-image');
  return publishAsset(root, stem, ext, (temp) => fs.writeFile(temp, bytes));
}

function assertWithinSizeLimit(size: number, label: string): void {
  if (size > MAX_IMAGE_BYTES) {
    throw new Error(
      `image exceeds the ${MAX_IMAGE_BYTES / MIB} MiB limit: ${label}`,
    );
  }
}

/**
 * Write bytes into `<vault>/assets/` under a unique name. The bytes are first
 * written to a temp file next to the target, an exclusive placeholder
 * reserves the final name (refusing to clobber an existing file), and a
 * rename publishes the content atomically.
 */
async function publishAsset(
  root: string,
  stem: string,
  ext: ImageExtension,
  fill: (tempPath: string) => Promise<void>,
): Promise<AttachImageResult> {
  const dir = resolveWithinVault(root, ASSETS_DIR);
  await fs.mkdir(dir, { recursive: true });

  let name = await uniqueAssetName(dir, stem, ext);
  let target = path.join(dir, name);
  const temp = path.join(dir, `.${name}.${randomUUID()}.tmp`);

  let reserved = false;
  try {
    await fill(temp);

    // A concurrent attach (e.g. a multi-file drop) can choose the same
    // unique name between the directory scan and the exclusive create.
    // Re-scan and retry instead of failing that image.
    for (let attempt = 0; ; attempt += 1) {
      try {
        const handle = await fs.open(target, 'wx');
        reserved = true;
        await handle.close();
        break;
      } catch (error) {
        if (
          (error as NodeJS.ErrnoException).code !== 'EEXIST' ||
          attempt >= 100
        ) {
          throw error;
        }
        name = await uniqueAssetName(dir, stem, ext);
        target = path.join(dir, name);
      }
    }

    await fs.rename(temp, target);
  } catch (error) {
    if (reserved) {
      await fs.rm(target, { force: true }).catch(() => undefined);
    }
    throw error;
  } finally {
    await fs.rm(temp, { force: true }).catch(() => undefined);
  }

  return { relPath: `${ASSETS_DIR}/${name}`, linked: false };
}

async function uniqueAssetName(
  dir: string,
  stem: string,
  ext: ImageExtension,
): Promise<string> {
  const entries = await fs
    .readdir(dir)
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [] as string[];
      throw error;
    });
  const taken = new Set(entries.map((entry) => entry.toLowerCase()));

  let candidate = `${stem}.${ext}`;
  let counter = 2;
  while (taken.has(candidate.toLowerCase())) {
    candidate = `${stem} (${counter}).${ext}`;
    counter += 1;
  }
  return candidate;
}

/**
 * Read an image from the vault for the `note-asset:` protocol.
 *
 * Rejects empty paths, traversal/absolute paths, unsupported extensions,
 * missing or non-file targets, and symlinks whose real target escapes the
 * real vault root.
 *
 * @throws {Error} when the asset cannot be served.
 */
export async function readAsset(
  root: string,
  relPath: string,
): Promise<{ data: Buffer; mime: string }> {
  if (relPath === '') {
    throw new Error('image path must not be empty');
  }

  const ext = imageExtension(relPath);
  if (ext === null) {
    throw new Error(`unsupported image type: ${relPath}`);
  }

  const target = resolveWithinVault(root, relPath);
  const realRoot = await fs.realpath(root);
  const realTarget = await fs.realpath(target);

  if (!isWithin(realRoot, realTarget)) {
    throw new Error(`image escapes the vault root: ${relPath}`);
  }

  const stat = await fs.stat(realTarget);
  if (!stat.isFile()) {
    throw new Error(`image is not a file: ${relPath}`);
  }

  return {
    data: await fs.readFile(realTarget),
    mime: IMAGE_MIME_TYPES[ext],
  };
}

/**
 * Parse a `note-asset://vault/<path>` URL into a vault-relative POSIX path.
 * Returns `null` for other schemes/hosts, empty paths, and traversal
 * segments (which `readAsset` would reject anyway).
 */
export function assetRelPathFromUrl(rawUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'note-asset:' || url.hostname !== 'vault') return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }

  const relPath = decoded.replace(/^\/+/, '');
  if (relPath === '' || relPath.split('/').includes('..')) return null;
  return relPath;
}

function isWithin(rootAbs: string, candidate: string): boolean {
  return candidate === rootAbs || candidate.startsWith(`${rootAbs}${path.sep}`);
}
