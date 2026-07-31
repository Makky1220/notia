export interface ThemeDefinition {
  id: string;
  name: string;
  preview: {
    bg: string;
    surface: string;
    text: string;
    accent: string;
  };
}

export const THEME_STORAGE_KEY = 'note-app-theme';

export const THEMES: ThemeDefinition[] = [
  {
    id: 'one-dark',
    name: 'One Dark',
    preview: {
      bg: '#282c34',
      surface: '#21252b',
      text: '#abb2bf',
      accent: '#61afef',
    },
  },
  {
    id: 'light',
    name: 'Light',
    preview: {
      bg: '#ffffff',
      surface: '#eef1f4',
      text: '#475569',
      accent: '#0ea5e9',
    },
  },
  {
    id: 'kanagawa-wave',
    name: 'Kanagawa Wave',
    preview: {
      bg: '#1f1f28',
      surface: '#16161d',
      text: '#dcd7ba',
      accent: '#7e9cd8',
    },
  },
  {
    id: 'kanagawa-dragon',
    name: 'Kanagawa Dragon',
    preview: {
      bg: '#181616',
      surface: '#0f0d0c',
      text: '#c5c9c5',
      accent: '#8a9a7b',
    },
  },
  {
    id: 'kanagawa-lotus',
    name: 'Kanagawa Lotus',
    preview: {
      bg: '#f2ecbc',
      surface: '#e9dfc0',
      text: '#545464',
      accent: '#2d4f67',
    },
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    preview: {
      bg: '#002b36',
      surface: '#00212b',
      text: '#839496',
      accent: '#268bd2',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    preview: {
      bg: '#2e3440',
      surface: '#242933',
      text: '#d8dee9',
      accent: '#88c0d0',
    },
  },
];

export function getStoredTheme(): string {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved && THEMES.some((t) => t.id === saved)) return saved;
  return THEMES[0].id;
}

export function saveTheme(id: string): void {
  localStorage.setItem(THEME_STORAGE_KEY, id);
}

export function applyTheme(id: string): void {
  document.documentElement.dataset.theme = id;
}
