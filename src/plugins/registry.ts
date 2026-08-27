import type { PluginPack, ThemePlugin } from './types';

export const DEFAULT_THEME_ID = 'default-dark';

const themes = new Map<string, ThemePlugin>();
/** パックID => 登録順を保持 */
const packs = new Map<string, ThemePlugin[]>();
let disabledIds = new Set<string>();
let persistHook: ((ids: string[]) => void) | null = null;

export function configurePluginPersistence(
  persist: (ids: string[]) => void,
): void {
  persistHook = persist;
}

export function hydrateDisabledPlugins(ids: readonly string[]): void {
  disabledIds = new Set(ids);
}

export function getDisabledPluginIds(): string[] {
  return [...disabledIds];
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
  return themes.has(id) && !disabledIds.has(id);
}

export function setPluginEnabled(id: string, enabled: boolean): void {
  if (enabled) {
    disabledIds.delete(id);
  } else {
    disabledIds.add(id);
  }
  persistHook?.(getDisabledPluginIds());
}

export function getEnabledThemes(): ThemePlugin[] {
  return getThemePlugins().filter((theme) =>
    isPluginEnabled(theme.manifest.id),
  );
}

export function getDefaultThemeId(): string {
  return DEFAULT_THEME_ID;
}
