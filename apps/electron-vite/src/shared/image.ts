/** Image formats accepted by the vault asset store. */
export const IMAGE_EXTENSIONS = [
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'avif',
  'bmp',
  'svg',
] as const;

export type ImageExtension = (typeof IMAGE_EXTENSIONS)[number];

/** Extension → MIME type served by the `note-asset:` protocol. */
export const IMAGE_MIME_TYPES: Record<ImageExtension, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

/** Maximum size of a single image (25 MiB). */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/** An image handed to the main process for storage. */
export interface AttachImageInput {
  /** Original file name (used for the stored name and extension inference). */
  name?: string;
  /** MIME type used when `name` has no recognised extension. */
  mime?: string;
  /** Raw bytes (clipboard / drag payload that has no filesystem path). */
  data?: ArrayBuffer;
  /** Absolute path of an existing file (file picker / dropped file). */
  sourcePath?: string;
}

/** Where an attached image ended up. */
export interface AttachImageResult {
  /** Vault-relative POSIX path, e.g. `assets/pic.png`. */
  relPath: string;
  /** True when an existing vault image was linked instead of copied. */
  linked: boolean;
}

/** Outcome of the multi-file picker: successes and per-file errors. */
export interface PickImagesResult {
  relPaths: string[];
  errors: string[];
}

const EXTENSION_SET: ReadonlySet<string> = new Set(IMAGE_EXTENSIONS);

const MIME_TO_EXTENSION: Readonly<Record<string, ImageExtension>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/x-ms-bmp': 'bmp',
  'image/svg+xml': 'svg',
};

/** Last path segment, treating both `/` and `\` as separators. */
function baseName(name: string): string {
  const segments = name.split(/[\\/]/);
  return segments[segments.length - 1] ?? '';
}

/**
 * Case-insensitive image extension for `name`, or `null` when the name has
 * no dot-prefixed extension from `IMAGE_EXTENSIONS`.
 */
export function imageExtension(name: string): ImageExtension | null {
  const base = baseName(name);
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return null;
  const ext = base.slice(dot + 1).toLowerCase();
  return EXTENSION_SET.has(ext) ? (ext as ImageExtension) : null;
}

/** True when `name` ends in a supported image extension (any case). */
export function isImageFileName(name: string): boolean {
  return imageExtension(name) !== null;
}

/** MIME type for an image file name, or `null` for unsupported names. */
export function mimeTypeForImage(name: string): string | null {
  const ext = imageExtension(name);
  return ext === null ? null : IMAGE_MIME_TYPES[ext];
}

/**
 * Canonical extension for a MIME type (`image/jpeg` → `jpg`). Parameters such
 * as `; charset=…` are ignored; unknown or missing types yield `null`.
 */
export function extensionForMime(
  mime: string | undefined,
): ImageExtension | null {
  if (!mime) return null;
  const base = mime.split(';', 1)[0]?.trim().toLowerCase();
  if (!base) return null;
  return MIME_TO_EXTENSION[base] ?? null;
}
