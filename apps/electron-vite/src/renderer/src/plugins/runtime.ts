import { getDefaultThemeId, getTheme, isPluginEnabled } from './registry';
import { getBuiltinTheme, isBuiltinTheme } from '../lib/builtin-themes';
import type { ThemeAppearance } from './types';

/** テーマを適用する。ビルトインテーマまたは有効なプラグインテーマのみ適用し、
 * 未知のIDの場合はデフォルトテーマへフォールバック */
export function applyTheme(id: string): void {
  const themeId =
    isBuiltinTheme(id) || isPluginEnabled(id) ? id : getDefaultThemeId();
  document.documentElement.dataset.theme = themeId;
}

/**
 * 透過背景の ON/OFF を <html data-transparent> へ反映する。
 * 実際の半透明化は styles/themes/*.css の `[data-theme][data-transparent='true']` ルールが担う。
 */
export function applyTransparentBackground(enabled: boolean): void {
  if (enabled) {
    document.documentElement.dataset.transparent = 'true';
  } else {
    delete document.documentElement.dataset.transparent;
  }
}

/** 指定テーマの外観(dark/light)を取得する。未知のIDは dark 扱い */
export function getThemeAppearance(id: string): ThemeAppearance {
  return (
    getTheme(id)?.manifest.appearance ??
    getBuiltinTheme(id)?.appearance ??
    'dark'
  );
}
