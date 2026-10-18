export interface CodeLanguageDisplay {
  id: string;
  label: string;
  mono: string;
  color: string;
  known: boolean;
}

interface LanguageSpec {
  id: string;
  label: string;
  mono: string;
  color: string;
}

export const NEUTRAL_BADGE_COLOR = '#5b6470';

const LANGUAGE_SPECS: LanguageSpec[] = [
  { id: 'javascript', label: 'JavaScript', mono: 'JS', color: '#f7df1e' },
  { id: 'typescript', label: 'TypeScript', mono: 'TS', color: '#3178c6' },
  { id: 'jsx', label: 'JSX', mono: 'JSX', color: '#61dafb' },
  { id: 'tsx', label: 'TSX', mono: 'TSX', color: '#3178c6' },
  { id: 'json', label: 'JSON', mono: '{}', color: '#6e7681' },
  { id: 'html', label: 'HTML', mono: '<>', color: '#e34f26' },
  { id: 'css', label: 'CSS', mono: 'CSS', color: '#2965f1' },
  { id: 'scss', label: 'SCSS', mono: 'SCSS', color: '#cc6699' },
  { id: 'sass', label: 'Sass', mono: 'SASS', color: '#cc6699' },
  { id: 'less', label: 'Less', mono: 'LESS', color: '#1d365d' },
  { id: 'markdown', label: 'Markdown', mono: 'MD', color: '#083fa1' },
  { id: 'python', label: 'Python', mono: 'PY', color: '#3776ab' },
  { id: 'ruby', label: 'Ruby', mono: 'RB', color: '#cc342d' },
  { id: 'go', label: 'Go', mono: 'GO', color: '#00add8' },
  { id: 'rust', label: 'Rust', mono: 'RS', color: '#dea584' },
  { id: 'java', label: 'Java', mono: 'JV', color: '#b07219' },
  { id: 'c', label: 'C', mono: 'C', color: '#555555' },
  { id: 'cpp', label: 'C++', mono: 'C++', color: '#00599c' },
  { id: 'csharp', label: 'C#', mono: 'C#', color: '#239120' },
  { id: 'php', label: 'PHP', mono: 'PHP', color: '#777bb4' },
  { id: 'shell', label: 'Shell', mono: 'SH', color: '#4eaa25' },
  { id: 'yaml', label: 'YAML', mono: 'YML', color: '#cb171e' },
  { id: 'toml', label: 'TOML', mono: 'TOML', color: '#9c4221' },
  { id: 'sql', label: 'SQL', mono: 'SQL', color: '#e38c00' },
  { id: 'xml', label: 'XML', mono: 'XML', color: '#ff6600' },
  { id: 'vue', label: 'Vue', mono: 'VUE', color: '#41b883' },
  { id: 'svelte', label: 'Svelte', mono: 'SVE', color: '#ff3e00' },
  { id: 'swift', label: 'Swift', mono: 'SW', color: '#fa7343' },
  { id: 'kotlin', label: 'Kotlin', mono: 'KT', color: '#7f52ff' },
  { id: 'dart', label: 'Dart', mono: 'DA', color: '#0175c2' },
  { id: 'mermaid', label: 'Mermaid', mono: 'MMD', color: '#ff3670' },
  { id: 'docker', label: 'Dockerfile', mono: 'DK', color: '#2496ed' },
  { id: 'tex', label: 'LaTeX', mono: 'TEX', color: '#008080' },
  { id: 'r', label: 'R', mono: 'R', color: '#198ce7' },
  { id: 'graphql', label: 'GraphQL', mono: 'GQL', color: '#e10098' },
  { id: 'ini', label: 'INI', mono: 'INI', color: '#adb5bd' },
  { id: 'diff', label: 'Diff', mono: 'DIF', color: '#6e7681' },
  { id: 'text', label: 'Plain text', mono: 'TXT', color: '#6e7681' },
];

const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  node: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  py: 'python',
  python3: 'python',
  rb: 'ruby',
  golang: 'go',
  rs: 'rust',
  cs: 'csharp',
  'c#': 'csharp',
  'c++': 'cpp',
  cc: 'cpp',
  hpp: 'cpp',
  sh: 'shell',
  zsh: 'shell',
  bash: 'shell',
  console: 'shell',
  fish: 'shell',
  yml: 'yaml',
  md: 'markdown',
  mdx: 'markdown',
  htm: 'html',
  dockerfile: 'docker',
  gql: 'graphql',
  kt: 'kotlin',
  kts: 'kotlin',
  latex: 'tex',
  plaintext: 'text',
  txt: 'text',
};

const SPECS_BY_ID = new Map(LANGUAGE_SPECS.map((spec) => [spec.id, spec]));

function lookup(token: string): LanguageSpec | undefined {
  return (
    SPECS_BY_ID.get(token) ?? SPECS_BY_ID.get(LANGUAGE_ALIASES[token] ?? '')
  );
}

function normalizeToken(info: string): string {
  return info
    .trim()
    .split(/\s+/)[0]
    .replace(/^\{\.?/, '')
    .replace(/\}$/, '');
}

export function resolveCodeLanguage(
  info: string | null | undefined,
): CodeLanguageDisplay | null {
  if (!info) return null;
  const token = normalizeToken(info);
  if (!token) return null;
  const key = token.toLowerCase();
  const spec = lookup(key);
  if (spec) {
    return { ...spec, known: true };
  }
  return {
    id: key,
    label: token,
    mono: token.slice(0, 3).toUpperCase(),
    color: NEUTRAL_BADGE_COLOR,
    known: false,
  };
}

export function badgeTextColor(color: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(color);
  if (!match) return '#ffffff';
  const value = Number.parseInt(match[1], 16);
  // White keeps the existing badge look whenever it stays readable; otherwise
  // fall back to dark text so the badge clears the WCAG 3:1 non-text minimum
  // (badge glyphs are graphics, not text). One of the two always clears 3:1.
  return contrastAgainstWhite(value) >= 3 ? '#ffffff' : '#111111';
}

function contrastAgainstWhite(rgb: number): number {
  const channel = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * channel((rgb >> 16) & 0xff) +
    0.7152 * channel((rgb >> 8) & 0xff) +
    0.0722 * channel(rgb & 0xff);
  // contrast of the background against white (white relative luminance is 1)
  return 1.05 / (luminance + 0.05);
}
