/**
 * Base URL used to resolve vault-relative image sources.
 *
 * Markdown image destinations are vault-root-relative POSIX paths
 * (`assets/photo.png`). The `note-asset:` protocol handler in the main process
 * serves exactly those paths, so relative sources are resolved against a
 * synthetic `vault` host.
 */
export const ASSET_URL_BASE = 'note-asset://vault/';

/** Any absolute URL scheme (`https:`, `data:`, `note-asset:`, `file:`, ...). */
const ABSOLUTE_SCHEME = /^[a-z][a-z\d+.-]*:/i;

/**
 * Resolve a Markdown `img src` for the preview.
 *
 * - Absolute URLs (any scheme), protocol-relative URLs, and fragment-only
 *   references are left untouched (trimmed).
 * - Vault-relative paths (including `./` and a leading `/`) are normalized
 *   against {@link ASSET_URL_BASE}, which escapes spaces and resolves `..`.
 * - Empty input returns the original string unchanged.
 * - If URL parsing throws, the original string is returned.
 */
export function toAssetUrl(src: string): string {
  const value = src.trim();
  if (value === '') return src;

  if (
    ABSOLUTE_SCHEME.test(value) ||
    value.startsWith('//') ||
    value.startsWith('#')
  ) {
    return value;
  }

  try {
    return new URL(value, ASSET_URL_BASE).href;
  } catch {
    return src;
  }
}
