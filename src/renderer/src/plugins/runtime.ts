import {
  getDefaultThemeId,
  getEnabledThemes,
  getTheme,
  isPluginEnabled,
} from './registry';
import type { ThemeAppearance, ThemePlugin } from './types';

const STYLE_ELEMENT_ID = 'plugin-theme-styles';

function themeToCss(theme: ThemePlugin): string {
  const vars = Object.entries(theme.variables)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `[data-theme='${theme.manifest.id}'] {\n${vars}\n}`;
}

/** 有効なテーマプラグインの CSS 変数を <style> タグへ注入する */
export function applyPluginStyles(): void {
  const css = getEnabledThemes().map(themeToCss).join('\n\n');
  let styleEl = document.getElementById(
    STYLE_ELEMENT_ID,
  ) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = css;
}

/** テーマを適用する。無効または未知のIDの場合はデフォルトテーマへフォールバック */
export function applyTheme(id: string): void {
  const themeId = isPluginEnabled(id) ? id : getDefaultThemeId();
  document.documentElement.dataset.theme = themeId;
}

/** 指定テーマの外観(dark/light)を取得する。未知のIDは dark 扱い */
export function getThemeAppearance(id: string): ThemeAppearance {
  return getTheme(id)?.manifest.appearance ?? 'dark';
}
