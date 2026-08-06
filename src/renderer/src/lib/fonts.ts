export interface FontSettings {
  ui: string;
  editor: string;
  size: number;
}

export const FONT_STORAGE_KEY = 'note-app-fonts';

const UI_FALLBACK_STACK =
  "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Hiragino Sans', 'Noto Sans JP', sans-serif";

const EDITOR_FALLBACK_STACK =
  "ui-monospace, 'SFMono-Regular', 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

export const DEFAULT_FONT_SETTINGS: FontSettings = {
  ui: 'system-ui',
  editor: 'SF Mono',
  size: 14,
};

const LEGACY_FONT_NAMES: Record<string, string> = {
  'system-ui': 'system-ui',
  'helvetica-neue': 'Helvetica Neue',
  arial: 'Arial',
  verdana: 'Verdana',
  roboto: 'Roboto',
  'segoe-ui': 'Segoe UI',
  georgia: 'Georgia',
  'times-new-roman': 'Times New Roman',
  palatino: 'Palatino',
  'sf-mono': 'SF Mono',
  menlo: 'Menlo',
  monaco: 'Monaco',
  consolas: 'Consolas',
  'courier-new': 'Courier New',
  'fira-code': 'Fira Code',
  'jetbrains-mono': 'JetBrains Mono',
  hack: 'Hack',
  'source-code-pro': 'Source Code Pro',
};

const MIN_FONT_SIZE = 6;
const MAX_FONT_SIZE = 120;

function sanitizeFontName(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function sanitizeSize(value: unknown): number {
  const size = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(size)) return DEFAULT_FONT_SETTINGS.size;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
}

export function getStoredFontSettings(): FontSettings {
  try {
    const raw = localStorage.getItem(FONT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FontSettings>;
      const ui = sanitizeFontName(parsed.ui, DEFAULT_FONT_SETTINGS.ui);
      const editor = sanitizeFontName(
        parsed.editor,
        DEFAULT_FONT_SETTINGS.editor,
      );
      return {
        ui: LEGACY_FONT_NAMES[ui] ?? ui,
        editor: LEGACY_FONT_NAMES[editor] ?? editor,
        size: sanitizeSize(parsed.size),
      };
    }
  } catch {
    // ignore malformed storage and fall back to defaults
  }
  return { ...DEFAULT_FONT_SETTINGS };
}

export function saveFontSettings(settings: FontSettings): void {
  localStorage.setItem(FONT_STORAGE_KEY, JSON.stringify(settings));
}

export function applyFontSettings(settings: FontSettings): void {
  const root = document.documentElement;
  const ui = sanitizeFontName(settings.ui, DEFAULT_FONT_SETTINGS.ui);
  const editor = sanitizeFontName(
    settings.editor,
    DEFAULT_FONT_SETTINGS.editor,
  );
  root.style.setProperty('--app-font-ui', `${ui}, ${UI_FALLBACK_STACK}`);
  root.style.setProperty(
    '--app-font-editor',
    `${editor}, ${EDITOR_FALLBACK_STACK}`,
  );
  root.style.setProperty(
    '--app-editor-font-size',
    `${sanitizeSize(settings.size)}px`,
  );
}
