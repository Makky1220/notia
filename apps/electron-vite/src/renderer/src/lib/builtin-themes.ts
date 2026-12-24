import type { OsThemeId } from './os-theme';

export interface BuiltinTheme {
  id: string;
  name: string;
  appearance: 'dark' | 'light';
  preview: { bg: string; surface: string; text: string; accent: string };
}

/** アプリに直接組み込まれたビルトインテーマ一覧。 */
export const BUILTIN_THEMES: readonly BuiltinTheme[] = [
  {
    id: 'default-dark',
    name: 'Default Dark',
    appearance: 'dark',
    preview: {
      bg: '#1e1e1e',
      surface: '#2a2a2d',
      text: '#f5f5f7',
      accent: '#0a84ff',
    },
  },
  {
    id: 'default-light',
    name: 'Default Light',
    appearance: 'light',
    preview: {
      bg: '#ffffff',
      surface: '#f5f5f7',
      text: '#1d1d1f',
      accent: '#007aff',
    },
  },
  {
    id: 'one-dark',
    name: 'One Dark',
    appearance: 'dark',
    preview: {
      bg: '#282c34',
      surface: '#21252b',
      text: '#abb2bf',
      accent: '#61afef',
    },
  },
  {
    id: 'one-light',
    name: 'One Light',
    appearance: 'light',
    preview: {
      bg: '#ffffff',
      surface: '#f5f5f7',
      text: '#1d1d1f',
      accent: '#61afef',
    },
  },
  {
    id: 'kanagawa-wave',
    name: 'Kanagawa Wave',
    appearance: 'dark',
    preview: {
      bg: '#1f1f28',
      surface: '#18181f',
      text: '#dcd7ba',
      accent: '#7e9cd8',
    },
  },
  {
    id: 'kanagawa-wave-light',
    name: 'Kanagawa Wave Light',
    appearance: 'light',
    preview: {
      bg: '#dcd7ba',
      surface: '#fdf6e3',
      text: '#545464',
      accent: '#7e9cd8',
    },
  },
  {
    id: 'kanagawa-dragon',
    name: 'Kanagawa Dragon',
    appearance: 'dark',
    preview: {
      bg: '#181616',
      surface: '#1f1b18',
      text: '#c5c9c5',
      accent: '#8a9a7b',
    },
  },
  {
    id: 'kanagawa-dragon-light',
    name: 'Kanagawa Dragon Light',
    appearance: 'light',
    preview: {
      bg: '#f5f5f7',
      surface: '#fdf6e3',
      text: '#545464',
      accent: '#8a9a7b',
    },
  },
  {
    id: 'kanagawa-lotus',
    name: 'Kanagawa Lotus',
    appearance: 'light',
    preview: {
      bg: '#f2ecbc',
      surface: '#fdf6e3',
      text: '#545464',
      accent: '#2d4f67',
    },
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    appearance: 'dark',
    preview: {
      bg: '#002b36',
      surface: '#073642',
      text: '#839496',
      accent: '#268bd2',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    appearance: 'light',
    preview: {
      bg: '#fdf6e3',
      surface: '#eee8d5',
      text: '#657b83',
      accent: '#268bd2',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    appearance: 'dark',
    preview: {
      bg: '#2e3440',
      surface: '#3b4252',
      text: '#d8dee9',
      accent: '#88c0d0',
    },
  },
  {
    id: 'nord-light',
    name: 'Nord Light',
    appearance: 'light',
    preview: {
      bg: '#eceff4',
      surface: '#e5e9f0',
      text: '#2e3440',
      accent: '#88c0d0',
    },
  },
] as const;

export const DEFAULT_DARK_THEME_ID = 'default-dark';
export const DEFAULT_LIGHT_THEME_ID = 'default-light';

/** 指定IDのビルトインテーマを取得する。 */
export function getBuiltinTheme(id: string): BuiltinTheme | undefined {
  return BUILTIN_THEMES.find((t) => t.id === id);
}

/** すべてのビルトインテーマIDを取得する。 */
export function getBuiltinThemeIds(): string[] {
  return BUILTIN_THEMES.map((t) => t.id);
}

/** テーマIDがビルトインテーマかどうかを判定する。 */
export function isBuiltinTheme(id: string): boolean {
  return BUILTIN_THEMES.some((t) => t.id === id);
}

/**
 * 保存済みテーマIDとOSテーマIDから実効テーマIDを解決する。
 *
 * 保存済みテーマが default-dark / default-light のいずれかの場合は、
 * OSの外観モードに従って対応するデフォルトテーマを返す。
 * それ以外のテーマID（ユーザーが明示的に選択したテーマ）はそのまま返す。
 */
export function resolveEffectiveThemeId(
  themeId: string,
  osThemeId: OsThemeId,
): string {
  if (themeId === DEFAULT_DARK_THEME_ID || themeId === DEFAULT_LIGHT_THEME_ID) {
    return osThemeId;
  }
  return themeId;
}
