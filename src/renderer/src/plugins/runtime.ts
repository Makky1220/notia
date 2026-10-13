import {
  getDefaultThemeId,
  getEnabledThemes,
  getTheme,
  isPluginEnabled,
} from './registry';
import type { ThemeAppearance, ThemePlugin } from './types';

const STYLE_ELEMENT_ID = 'plugin-theme-styles';

/**
 * 透過時に半透明化するクローム系トークン（ウィンドウ地・サイドバー・ホバー面）。
 * 背後のぼかしを見せるが、文字やボーダーは不透明のまま据え置く。
 */
const CHROME_TOKENS = [
  '--app-window',
  '--app-bg',
  '--app-base',
  '--app-sidebar',
  '--app-hover',
  '--app-hover-strong',
];

/**
 * 透過時に半透明化する本文面トークン。エディタ/プレビューの可読性を保つため
 * クロームより不透明度を高くする。
 */
const SURFACE_TOKENS = [
  '--app-surface',
  '--app-surface-hover',
  '--app-editor-bg',
  '--app-editor-active-line',
  '--app-syntax-code-block-bg',
  '--app-syntax-inline-code-bg',
];

/** 外観別の不透明度（可読性重視）。 */
const TRANSLUCENT_ALPHA = {
  dark: { chrome: '55%', surface: '72%' },
  light: { chrome: '68%', surface: '80%' },
} as const;

function themeToCss(theme: ThemePlugin): string {
  const vars = Object.entries(theme.variables)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `[data-theme='${theme.manifest.id}'] {\n${vars}\n}`;
}

/**
 * テーマごとに、透過トグル（`[data-transparent='true']`）が付いたときだけ効く
 * 半透明の面トークンを生成する。
 *
 * 元の値はテーマ定義のリテラル（hex 等）をそのまま `color-mix` に渡すため、
 * `var()` の自己参照（循環）にならず、全同梱テーマへ自動適用できる。
 */
export function themeToTranslucentCss(theme: ThemePlugin): string {
  const appearance = theme.manifest.appearance === 'light' ? 'light' : 'dark';
  const alpha = TRANSLUCENT_ALPHA[appearance];
  const vars = [
    ...CHROME_TOKENS.map((token) => [token, alpha.chrome] as const),
    ...SURFACE_TOKENS.map((token) => [token, alpha.surface] as const),
  ]
    .filter(([token]) => theme.variables[token] !== undefined)
    .map(
      ([token, ratio]) =>
        `  ${token}: color-mix(in srgb, ${theme.variables[token]} ${ratio}, transparent);`,
    )
    .join('\n');
  if (!vars) return '';
  return `[data-theme='${theme.manifest.id}'][data-transparent='true'] {\n${vars}\n}`;
}

/** 有効なテーマプラグインの CSS 変数を <style> タグへ注入する */
export function applyPluginStyles(): void {
  const css = getEnabledThemes()
    .flatMap((theme) => [themeToCss(theme), themeToTranslucentCss(theme)])
    .filter(Boolean)
    .join('\n\n');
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

/**
 * 透過背景の ON/OFF を <html data-transparent> へ反映する。
 * 実際の半透明化は注入済みの `[data-theme][data-transparent='true']` ルールが担う。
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
