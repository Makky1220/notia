import * as fs from 'fs/promises';
import { homedir } from 'os';
import { dirname, join } from 'path';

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
  tursoDatabaseUrl: string;
  tursoAuthToken: string;
  notesImported: boolean;
}

export const SETTINGS_VERSION = 1;
export const SETTINGS_DIR_NAME = 'note-app';
export const SETTINGS_FILE_NAME = 'settings.json';
export const SETTINGS_BACKUP_SUFFIX = '.bak';
export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 120;

export const DEFAULT_SETTINGS: AppSettings = {
  version: SETTINGS_VERSION,
  notesFolder: '',
  themeId: 'default-dark',
  disabledPlugins: [],
  fontSettings: {
    ui: 'system-ui',
    editor: 'SF Mono',
    size: 14,
  },
  tursoDatabaseUrl: '',
  tursoAuthToken: '',
  notesImported: false,
};

function resolveConfigBaseDir(): string {
  return process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
}

export function resolveSettingsPath(): string {
  return join(resolveConfigBaseDir(), SETTINGS_DIR_NAME, SETTINGS_FILE_NAME);
}

function sanitizeFontName(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function sanitizeSize(value: unknown): number {
  const size = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(size)) return DEFAULT_SETTINGS.fontSettings.size;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
}

function mergeFontSettings(value: unknown): FontSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    ui: sanitizeFontName(raw.ui, DEFAULT_SETTINGS.fontSettings.ui),
    editor: sanitizeFontName(raw.editor, DEFAULT_SETTINGS.fontSettings.editor),
    size: sanitizeSize(raw.size),
  };
}

function mergeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function mergeSettings(value: unknown): AppSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    version: SETTINGS_VERSION,
    notesFolder:
      typeof raw.notesFolder === 'string'
        ? raw.notesFolder
        : DEFAULT_SETTINGS.notesFolder,
    themeId:
      typeof raw.themeId === 'string' ? raw.themeId : DEFAULT_SETTINGS.themeId,
    disabledPlugins: mergeStringArray(raw.disabledPlugins),
    fontSettings: mergeFontSettings(raw.fontSettings),
    tursoDatabaseUrl:
      typeof raw.tursoDatabaseUrl === 'string' && raw.tursoDatabaseUrl.trim()
        ? raw.tursoDatabaseUrl.trim()
        : DEFAULT_SETTINGS.tursoDatabaseUrl,
    tursoAuthToken:
      typeof raw.tursoAuthToken === 'string' && raw.tursoAuthToken.trim()
        ? raw.tursoAuthToken.trim()
        : DEFAULT_SETTINGS.tursoAuthToken,
    notesImported:
      typeof raw.notesImported === 'boolean'
        ? raw.notesImported
        : DEFAULT_SETTINGS.notesImported,
  };
}

// Serializes every settings write so concurrent renderer-triggered updates
// (theme, fonts, sync, plugins, import) can never race the same temp file or
// drop a partial read-modify-write.
let writeQueue: Promise<void> = Promise.resolve();

function serializeWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function recoverCorruptFile(filePath: string): Promise<void> {
  try {
    await fs.rename(filePath, `${filePath}${SETTINGS_BACKUP_SUFFIX}`);
  } catch {
    // 退避できない場合は上書きして復旧する
  }
}

export async function loadSettings(): Promise<AppSettings | null> {
  const filePath = resolveSettingsPath();
  let content: string;
  try {
    content = await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
  try {
    return mergeSettings(JSON.parse(content));
  } catch {
    await recoverCorruptFile(filePath);
    return null;
  }
}

async function persistSettings(settings: AppSettings): Promise<void> {
  const filePath = resolveSettingsPath();
  await fs.mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const content = `${JSON.stringify(settings, null, 2)}\n`;
  try {
    await fs.writeFile(tempPath, content, 'utf-8');
    await fs.rename(tempPath, filePath);
  } catch {
    // Fall back to direct write if the temp path is unavailable or a rename
    // is unexpectedly raced (e.g. another process touched the temp file).
    await fs.writeFile(filePath, content, 'utf-8');
  }
}

export function saveSettings(settings: AppSettings): Promise<void> {
  return serializeWrite(() => persistSettings(settings));
}

export function updateSettings(partial: unknown): Promise<AppSettings> {
  return serializeWrite(async () => {
    const current = (await loadSettings()) ?? DEFAULT_SETTINGS;
    const next = mergeSettings({
      ...current,
      ...(typeof partial === 'object' && partial !== null ? partial : {}),
    });
    await persistSettings(next);
    return next;
  });
}
