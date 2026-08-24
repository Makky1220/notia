import type { AppSettings } from '#preload/index.d';

import { parseFontSettings } from './fonts';

const LEGACY_FOLDER_KEY = 'note-app-folder';
const LEGACY_THEME_KEY = 'note-app-theme';
const LEGACY_PLUGINS_KEY = 'note-app-plugins';
const LEGACY_FONTS_KEY = 'note-app-fonts';

const LEGACY_KEYS = [
  LEGACY_FOLDER_KEY,
  LEGACY_THEME_KEY,
  LEGACY_PLUGINS_KEY,
  LEGACY_FONTS_KEY,
];

export const readLegacySettingsSeed = (): Partial<AppSettings> => {
  const seed: Partial<AppSettings> = {};

  const folder = localStorage.getItem(LEGACY_FOLDER_KEY);
  if (folder) seed.notesFolder = folder;

  const themeId = localStorage.getItem(LEGACY_THEME_KEY);
  if (themeId) seed.themeId = themeId;

  try {
    const rawPlugins = localStorage.getItem(LEGACY_PLUGINS_KEY);
    if (rawPlugins) {
      const parsed: unknown = JSON.parse(rawPlugins);
      if (Array.isArray(parsed)) {
        seed.disabledPlugins = parsed.filter(
          (id): id is string => typeof id === 'string',
        );
      }
    }
  } catch {
    // 破損した旧値は無視する
  }

  try {
    const rawFonts = localStorage.getItem(LEGACY_FONTS_KEY);
    if (rawFonts) {
      seed.fontSettings = parseFontSettings(JSON.parse(rawFonts));
    }
  } catch {
    // 破損した旧値は無視する
  }

  return seed;
};

export const clearLegacySettings = (): void => {
  for (const key of LEGACY_KEYS) {
    localStorage.removeItem(key);
  }
};
