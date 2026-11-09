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
  json5: 'json',
  jsonc: 'json',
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
