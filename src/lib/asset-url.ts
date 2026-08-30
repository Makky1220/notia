function normalizeSlashes(p: string): string {
  return p.replace(/\\/g, '/');
}

function decodeSafely(p: string): string {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
}

function isAbsolutePath(p: string): boolean {
  return p.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(p);
}

function resolvePosix(baseDir: string, relPath: string): string {
  const segments: string[] = [];
  const push = (seg: string) => {
    if (seg === '' || seg === '.') return;
    if (seg === '..') segments.pop();
    else segments.push(seg);
  };
  for (const seg of normalizeSlashes(baseDir).split('/')) push(seg);
  for (const seg of normalizeSlashes(relPath).split('/')) push(seg);
  return segments.join('/');
}

export function relativeToAbsolute(notePath: string, relPath: string): string {
  const decoded = decodeSafely(normalizeSlashes(relPath));
  if (isAbsolutePath(decoded)) return decoded;
  const baseDir = normalizeSlashes(notePath).replace(/\/[^/]*$/, '');
  const resolved = resolvePosix(baseDir, decoded);
  return normalizeSlashes(notePath).startsWith('/') ? `/${resolved}` : resolved;
}

function localAssetUrl(absPath: string): string {
  return `asset://localhost/${encodeURIComponent(normalizeSlashes(absPath))}`;
}

export function toAssetUrl(absPath: string): string {
  const normalized = normalizeSlashes(absPath);
  const internals = (
    window as unknown as {
      __TAURI_INTERNALS__?: {
        convertFileSrc: (path: string, protocol?: string) => string;
      };
    }
  ).__TAURI_INTERNALS__;
  if (internals?.convertFileSrc) return internals.convertFileSrc(normalized);
  return localAssetUrl(normalized);
}
