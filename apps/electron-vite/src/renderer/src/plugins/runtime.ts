import {
  getDefaultThemeId,
  getTheme,
  isPluginEnabled,
} from './registry';
import type { ThemeAppearance } from './types';

/** テーマを適用する。無効または未知のIDの場合はデフォルトテーマへフォールバック */
export function applyTheme(id: string): void {
  const themeId = isPluginEnabled(id) ? id : getDefaultThemeId();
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
  return getTheme(id)?.manifest.appearance ?? 'dark';
}
