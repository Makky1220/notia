import * as fs from 'fs/promises';
import { homedir } from 'os';
import { dirname, join } from 'path';

import { normalizeCombo } from '#shared/keymap';
import { KEYMAP_ACTION_IDS } from '#shared/keymap-catalog';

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
  /** Keymap overrides: action id → canonical combo (defaults are not stored). */
  keymap: Record<string, string>;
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
  keymap: {},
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

function mergeKeymap(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null) return {};
  const result: Record<string, string> = {};
  for (const [actionId, raw] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (!KEYMAP_ACTION_IDS.has(actionId)) continue;
    if (typeof raw !== 'string') continue;
    const canonical = normalizeCombo(raw);
    if (canonical === null) continue;
    result[actionId] = canonical;
  }
  return result;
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
    keymap: mergeKeymap(raw.keymap),
  };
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

export async function saveSettings(settings: AppSettings): Promise<void> {
  const filePath = resolveSettingsPath();
  await fs.mkdir(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  await fs.writeFile(
    tempPath,
    `${JSON.stringify(settings, null, 2)}\n`,
    'utf-8',
  );
  await fs.rename(tempPath, filePath);
}

let writeChain: Promise<void> = Promise.resolve();

export function updateSettings(partial: unknown): Promise<AppSettings> {
  const run = writeChain.then(async () => {
    const current = (await loadSettings()) ?? DEFAULT_SETTINGS;
    const next = mergeSettings({
      ...current,
      ...(typeof partial === 'object' && partial !== null ? partial : {}),
    });
    await saveSettings(next);
    return next;
  });
  // 失敗しても後続の書き込みをブロックしないよう、チェーンには拒否を伝播させない
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
