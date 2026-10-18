export interface CodeLanguageDisplay {
  id: string;
  label: string;
  mono: string;
  known: boolean;
}

interface LanguageSpec {
  id: string;
  label: string;
  mono: string;
}

/**
 * Every language badge shares this one chip color — known languages, the
 * monogram fallback, and unknown languages all look the same. The glyph inside
 * is drawn in whatever `badgeTextColor` picks for it (white for this chip).
 */
export const LANGUAGE_BADGE_COLOR = '#5b6470';

const LANGUAGE_SPECS: LanguageSpec[] = [
  { id: 'javascript', label: 'JavaScript', mono: 'JS' },
  { id: 'typescript', label: 'TypeScript', mono: 'TS' },
  { id: 'jsx', label: 'JSX', mono: 'JSX' },
  { id: 'tsx', label: 'TSX', mono: 'TSX' },
  { id: 'json', label: 'JSON', mono: '{}' },
  { id: 'html', label: 'HTML', mono: '<>' },
  { id: 'css', label: 'CSS', mono: 'CSS' },
  { id: 'scss', label: 'SCSS', mono: 'SCSS' },
  { id: 'sass', label: 'Sass', mono: 'SASS' },
  { id: 'less', label: 'Less', mono: 'LESS' },
  { id: 'markdown', label: 'Markdown', mono: 'MD' },
  { id: 'python', label: 'Python', mono: 'PY' },
  { id: 'ruby', label: 'Ruby', mono: 'RB' },
  { id: 'go', label: 'Go', mono: 'GO' },
  { id: 'rust', label: 'Rust', mono: 'RS' },
  { id: 'java', label: 'Java', mono: 'JV' },
  { id: 'c', label: 'C', mono: 'C' },
  { id: 'cpp', label: 'C++', mono: 'C++' },
  { id: 'csharp', label: 'C#', mono: 'C#' },
  { id: 'php', label: 'PHP', mono: 'PHP' },
  { id: 'shell', label: 'Shell', mono: 'SH' },
  { id: 'yaml', label: 'YAML', mono: 'YML' },
  { id: 'toml', label: 'TOML', mono: 'TOML' },
  { id: 'sql', label: 'SQL', mono: 'SQL' },
  { id: 'xml', label: 'XML', mono: 'XML' },
  { id: 'vue', label: 'Vue', mono: 'VUE' },
  { id: 'svelte', label: 'Svelte', mono: 'SVE' },
  { id: 'swift', label: 'Swift', mono: 'SW' },
  { id: 'kotlin', label: 'Kotlin', mono: 'KT' },
  { id: 'dart', label: 'Dart', mono: 'DA' },
  { id: 'mermaid', label: 'Mermaid', mono: 'MMD' },
  { id: 'docker', label: 'Dockerfile', mono: 'DK' },
  { id: 'tex', label: 'LaTeX', mono: 'TEX' },
  { id: 'r', label: 'R', mono: 'R' },
  { id: 'graphql', label: 'GraphQL', mono: 'GQL' },
  { id: 'ini', label: 'INI', mono: 'INI' },
  { id: 'diff', label: 'Diff', mono: 'DIF' },
  { id: 'text', label: 'Plain text', mono: 'TXT' },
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
