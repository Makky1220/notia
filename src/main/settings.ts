import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { dirname, join } from 'path';

export const SETTINGS_VERSION = 1;
export const SETTINGS_DIR = 'note-app';
export const SETTINGS_FILE = 'settings.json';
export const SETTINGS_BACKUP_FILE = 'settings.json.bak';
export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 120;

export interface FontSettings {
  ui: string;
  editor: string;
  size: number;
}

export interface AppSettings {
  version: number;
  notesFolder: string;
  themeId: string;
  disabledPlugins: string[];
  fontSettings: FontSettings;
  vimMode: boolean;
}

export interface AppSettingsSnake {
  version: number;
  notes_folder: string;
  theme_id: string;
  disabled_plugins: string[];
  font_settings: FontSettings;
  vim_mode: boolean;
}

type MergePatch = Omit<Partial<AppSettingsSnake>, 'font_settings'> & {
  font_settings?: Partial<FontSettings>;
};

export type SettingsPatch = Omit<Partial<AppSettings>, 'fontSettings'> & {
  fontSettings?: Partial<FontSettings>;
};

export const defaultSettings = (): AppSettingsSnake => ({
  version: SETTINGS_VERSION,
  notes_folder: '',
  theme_id: 'default-dark',
  disabled_plugins: [],
  font_settings: { ui: 'system-ui', editor: 'SF Mono', size: 14 },
  vim_mode: false,
});

export const resolveSettingsPath = (baseDir?: string): string => {
  const base =
    baseDir || process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(base, SETTINGS_DIR, SETTINGS_FILE);
};

const sanitizeFontName = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed === '' ? fallback : trimmed;
};

const clampSize = (value: unknown, current: number): number => {
  if (typeof value !== 'number' || !Number.isInteger(value)) return current;
  return Math.min(Math.max(value, MIN_FONT_SIZE), MAX_FONT_SIZE);
};

export const mergeSettings = (
  partial: MergePatch,
  current: AppSettingsSnake,
): AppSettingsSnake => {
  const font = partial.font_settings;
  return {
    version: SETTINGS_VERSION,
    notes_folder:
      typeof partial.notes_folder === 'string'
        ? partial.notes_folder
        : current.notes_folder,
    theme_id:
      typeof partial.theme_id === 'string'
        ? partial.theme_id
        : current.theme_id,
    disabled_plugins: Array.isArray(partial.disabled_plugins)
      ? partial.disabled_plugins.filter(
          (id): id is string => typeof id === 'string',
        )
      : current.disabled_plugins,
    font_settings: font
      ? {
          ui: sanitizeFontName(font.ui, current.font_settings.ui),
          editor: sanitizeFontName(font.editor, current.font_settings.editor),
          size: clampSize(font.size, current.font_settings.size),
        }
      : current.font_settings,
    vim_mode:
      typeof partial.vim_mode === 'boolean'
        ? partial.vim_mode
        : current.vim_mode,
  };
};

export const toCamel = (settings: AppSettingsSnake): AppSettings => ({
  version: settings.version,
  notesFolder: settings.notes_folder,
  themeId: settings.theme_id,
  disabledPlugins: settings.disabled_plugins,
  fontSettings: { ...settings.font_settings },
  vimMode: settings.vim_mode,
});

export const toSnake = (partial: SettingsPatch): MergePatch => {
  const snake: MergePatch = {};
  if (partial.notesFolder !== undefined)
    snake.notes_folder = partial.notesFolder;
  if (partial.themeId !== undefined) snake.theme_id = partial.themeId;
  if (partial.disabledPlugins !== undefined) {
    snake.disabled_plugins = partial.disabledPlugins;
  }
  if (partial.fontSettings !== undefined) {
    snake.font_settings = { ...partial.fontSettings };
  }
  if (partial.vimMode !== undefined) snake.vim_mode = partial.vimMode;
  return snake;
};

export const readSettingsRaw = (baseDir?: string): AppSettingsSnake | null => {
  const path = resolveSettingsPath(baseDir);
  let raw: string;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return null;
    throw err;
  }
  try {
    const parsed = JSON.parse(raw) as MergePatch;
    return mergeSettings(parsed, defaultSettings());
  } catch {
    try {
      renameSync(path, join(dirname(path), SETTINGS_BACKUP_FILE));
    } catch {
      // backup が取れなくても読み込みとしては失敗扱いで続行する
    }
    return null;
  }
};

export const saveSettings = (
  baseDir: string | undefined,
  settings: AppSettingsSnake,
): void => {
  const path = resolveSettingsPath(baseDir);
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
  renameSync(tmp, path);
};

export const loadSettings = (baseDir?: string): AppSettings | null => {
  const raw = readSettingsRaw(baseDir);
  return raw ? toCamel(raw) : null;
};

export const updateSettings = (
  partial: SettingsPatch,
  baseDir?: string,
): AppSettings => {
  const current = readSettingsRaw(baseDir) ?? defaultSettings();
  const next = mergeSettings(toSnake(partial), current);
  saveSettings(baseDir, next);
  return toCamel(next);
};
