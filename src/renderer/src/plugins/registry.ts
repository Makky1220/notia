import type { PluginPack, ThemePlugin } from './types';

export const THEME_STORAGE_KEY = 'note-app-theme';
const DISABLED_PLUGINS_STORAGE_KEY = 'note-app-plugins';

export const DEFAULT_THEME_ID = 'default-dark';

const themes = new Map<string, ThemePlugin>();
/** パックID => 登録順を保持 */
const packs = new Map<string, ThemePlugin[]>();
let disabledIds: Set<string> | null = null;

function loadDisabledIds(): Set<string> {
  if (disabledIds) return disabledIds;
  disabledIds = new Set();
  try {
    const raw = localStorage.getItem(DISABLED_PLUGINS_STORAGE_KEY);
    if (!raw) return disabledIds;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        if (typeof id === 'string') disabledIds.add(id);
      }
    }
  } catch {
    // 破損している場合はデフォルト(全有効)に戻す
  }
  return disabledIds;
}

function persistDisabledIds(): void {
  try {
    localStorage.setItem(
      DISABLED_PLUGINS_STORAGE_KEY,
      JSON.stringify([...loadDisabledIds()]),
    );
  } catch {
    // 永続化に失敗しても動作は継続
  }
}

export function registerPack(pack: PluginPack): void {
  const list = packs.get(pack.id) ?? [];
  for (const theme of pack.themes) {
    const { id } = theme.manifest;
    if (themes.has(id)) {
      throw new Error(`[plugin] duplicate theme id: ${id}`);
    }
    themes.set(id, theme);
    list.push(theme);
  }
  packs.set(pack.id, list);
}

export function getThemePacks(): { id: string; themes: ThemePlugin[] }[] {
  return [...packs.entries()].map(([id, themeList]) => ({
    id,
    themes: themeList,
  }));
}

export function getThemePlugins(): ThemePlugin[] {
  return [...themes.values()];
}

export function getTheme(id: string): ThemePlugin | undefined {
  return themes.get(id);
}

export function isPluginEnabled(id: string): boolean {
  return themes.has(id) && !loadDisabledIds().has(id);
}

export function setPluginEnabled(id: string, enabled: boolean): void {
  const disabled = loadDisabledIds();
  if (enabled) {
    disabled.delete(id);
  } else {
    disabled.add(id);
  }
  persistDisabledIds();
}

export function getEnabledThemes(): ThemePlugin[] {
  return getThemePlugins().filter((theme) =>
    isPluginEnabled(theme.manifest.id),
  );
}

export function getDefaultThemeId(): string {
  return DEFAULT_THEME_ID;
}

export function getStoredTheme(): string {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved && isPluginEnabled(saved)) return saved;
  } catch {
    // localStorage 未初期化などはデフォルトにフォールバック
  }
  return DEFAULT_THEME_ID;
}

export function saveTheme(id: string): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // 永続化に失敗しても動作は継続
  }
}
