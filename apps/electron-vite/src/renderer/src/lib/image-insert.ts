import { type EditorView } from '@codemirror/view';

import { type AttachImageInput, isImageFileName } from '#shared/image';

const ALT_FALLBACK = 'image';

/** Percent-decode a path segment, keeping the raw text when it is malformed. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Last path segment of a POSIX-style vault-relative path. */
function lastSegment(relPath: string): string {
  const segments = relPath.split('/');
  return segments[segments.length - 1] ?? '';
}

/**
 * Encode one destination segment. `encodeURIComponent` leaves parentheses
 * unescaped, but an unmatched `)` would terminate the Markdown destination
 * early, so encode both explicitly.
 */
function encodePathSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[()]/g, (char) =>
    char === '(' ? '%28' : '%29',
  );
}

/**
 * Turn a vault-relative image path into Markdown.
 *
 * The alt text is the percent-decoded file name stem (bracket and line-break
 * characters removed, falling back to `image`). Each destination segment is
 * encoded with `encodeURIComponent`, so spaces and non-ASCII names stay valid
 * inside `(...)`.
 */
export function markdownForImage(relPath: string): string {
  const decoded = decodeSegment(lastSegment(relPath));
  const dot = decoded.lastIndexOf('.');
  const rawStem = dot >= 0 ? decoded.slice(0, dot) : decoded;
  const stem = Array.from(rawStem)
    .filter((ch) => ch !== '[' && ch !== ']' && ch !== '\r' && ch !== '\n')
    .join('');
  const alt = stem === '' ? ALT_FALLBACK : stem;
  const destination = relPath.split('/').map(encodePathSegment).join('/');
  return `![${alt}](${destination})`;
}

/** Clamp `value` into the inclusive `0..max` range. */
function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

/**
 * Insert Markdown image links into the editor at `pos` (default: the current
 * selection head), leaving the caret after the inserted text. Returns `false`
 * when there is nothing to insert or the editor is detached.
 */
export function insertImages(
  view: EditorView,
  relPaths: string[],
  pos?: number,
): boolean {
  if (!view.dom.isConnected) return false;

  const paths = relPaths.filter((relPath) => relPath !== '');
  if (paths.length === 0) return false;

  const from = clamp(
    pos ?? view.state.selection.main.head,
    view.state.doc.length,
  );
  const insert = paths.map(markdownForImage).join('\n');
  const anchor = from + insert.length;

  view.dispatch({
    changes: { from, insert },
    selection: { anchor, head: anchor },
  });
  view.focus();
  return true;
}

/** Image files contained in a drag/drop or clipboard payload. */
export function imageFilesFrom(data: DataTransfer | null | undefined): File[] {
  return Array.from(data?.files ?? []).filter(
    (file) =>
      isImageFileName(file.name) ||
      file.type.toLowerCase().startsWith('image/'),
  );
}

/**
 * Build the main-process attach payload for a renderer `File`.
 *
 * A filesystem path (via Electron's `webUtils`) is preferred so the main
 * process can copy the file directly. Clipboard images have no path, so their
 * bytes are sent instead.
 */
export async function attachInputForFile(
  file: File,
  getPathForFile?: (file: File) => string,
): Promise<AttachImageInput> {
  if (getPathForFile) {
    try {
      const sourcePath = getPathForFile(file);
      if (typeof sourcePath === 'string' && sourcePath !== '') {
        return { name: file.name, sourcePath };
      }
    } catch {
      // No path available (e.g. clipboard image); fall back to bytes.
    }
  }

  return {
    name: file.name,
    mime: file.type,
    data: await file.arrayBuffer(),
  };
}
