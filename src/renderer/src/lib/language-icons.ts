import type { SimpleIcon } from 'simple-icons';
import {
  siC,
  siCplusplus,
  siCss,
  siDart,
  siDocker,
  siGo,
  siGraphql,
  siHtml5,
  siJavascript,
  siJson,
  siKotlin,
  siLatex,
  siLess,
  siMarkdown,
  siMermaid,
  siPhp,
  siPython,
  siR,
  siReact,
  siRuby,
  siRust,
  siSass,
  siSwift,
  siSvelte,
  siToml,
  siTypescript,
  siVuedotjs,
  siXml,
  siYaml,
} from 'simple-icons';

/**
 * Code language id (`code-language.ts` `LanguageSpec.id`) → simple-icons logo.
 *
 * Only languages with a brand-accurate icon are listed; every other id falls
 * back to the monogram badge in `LanguageBadge`. Deliberate omissions:
 * - `java` / `csharp` / `sql` / `ini` / `diff` / `text` — no icon in simple-icons.
 * - `shell` — simple-icons' `shell` slug is the Shell oil brand, not the shell.
 *
 * Each icon is imported as a named `si*` binding so bundlers can tree-shake
 * unused logos (the package is side-effect free).
 */
export const LANGUAGE_ICONS: Readonly<Record<string, SimpleIcon>> = {
  javascript: siJavascript,
  jsx: siReact,
  typescript: siTypescript,
  tsx: siTypescript,
  json: siJson,
  html: siHtml5,
  css: siCss,
  scss: siSass,
  sass: siSass,
  less: siLess,
  markdown: siMarkdown,
  python: siPython,
  ruby: siRuby,
  go: siGo,
  rust: siRust,
  c: siC,
  cpp: siCplusplus,
  php: siPhp,
  yaml: siYaml,
  toml: siToml,
  xml: siXml,
  vue: siVuedotjs,
  svelte: siSvelte,
  swift: siSwift,
  kotlin: siKotlin,
  dart: siDart,
  mermaid: siMermaid,
  docker: siDocker,
  tex: siLatex,
  r: siR,
  graphql: siGraphql,
};

export function languageIcon(id: string): SimpleIcon | undefined {
  return LANGUAGE_ICONS[id];
}
