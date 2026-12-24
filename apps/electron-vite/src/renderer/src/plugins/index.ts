import { registerPack } from './registry';

export { registerPack };
export type {
  PluginType,
  ThemeAppearance,
  ThemePreview,
  ThemePluginManifest,
  ThemePlugin,
  PluginPack,
} from './types';
export { toThemePlugin } from './types';
export {
  DEFAULT_THEME_ID,
  getThemePacks,
  getThemePlugins,
  getTheme,
  isPluginEnabled,
  getEnabledThemes,
  getDefaultThemeId,
  configurePluginPersistence,
  hydrateDisabledPlugins,
  setPluginEnabled,
} from './registry';
export {
  applyTheme,
  applyTransparentBackground,
  getThemeAppearance,
} from './runtime';
