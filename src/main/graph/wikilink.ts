/**
 * Wikilink extraction for the note graph.
 *
 * These helpers are pure: they depend only on the markdown string passed in,
 * never touch the filesystem or database, and preserve enough positional
 * information (`stripCodeSegments`) to reason about where links came from.
 */

export interface Wikilink {
  target: string;
  section?: string;
  label?: string;
  embed: boolean;
}

const FENCE_OPEN = /^(`{3,}|~{3,})/;
const INLINE_CODE = /(`+)([\s\S]*?)\1/g;
const WIKILINK = /(!?)\[\[([^\]\n]+)\]\]/g;

/** フェンス付きコードブロック（``` / ~~~）とインラインコード（`…`）を
 *  空白に置換した文字列を返す。改行・行数・文字位置は保つ。 */
export function stripCodeSegments(markdown: string): string {
  const lines = markdown.split('\n');
  let fenceChar: '`' | '~' | null = null;
  let fenceLength = 0;

  const stripped = lines.map((line) => {
    if (fenceChar === null) {
      const opening = line.trimStart().match(FENCE_OPEN);
      if (opening) {
        fenceChar = opening[1][0] as '`' | '~';
        fenceLength = opening[1].length;
        return ' '.repeat(line.length);
      }
      return blankInlineCode(line);
    }

    const closing = new RegExp(`^\\${fenceChar}{${fenceLength},}$`);
    if (closing.test(line.trim())) {
      fenceChar = null;
      fenceLength = 0;
    }
    return ' '.repeat(line.length);
  });

  return stripped.join('\n');
}

/** Replace every inline code span (including its backticks) with spaces of
 *  the same width. Operates on a single line so newlines are never touched. */
function blankInlineCode(line: string): string {
  return line.replace(INLINE_CODE, (span) => ' '.repeat(span.length));
}

/** コードを除いた本文から [[…]] を抽出する。 */
export function extractWikilinks(markdown: string): Wikilink[] {
  const stripped = stripCodeSegments(markdown);
  const links: Wikilink[] = [];

  for (const match of stripped.matchAll(WIKILINK)) {
    const inner = match[2];

    // Split off the label first so a `|` inside the target/section is kept.
    const pipeIndex = inner.indexOf('|');
    const left = pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner;
    const rawLabel = pipeIndex >= 0 ? inner.slice(pipeIndex + 1) : undefined;

    const hashIndex = left.indexOf('#');
    const rawTarget = hashIndex >= 0 ? left.slice(0, hashIndex) : left;
    const rawSection = hashIndex >= 0 ? left.slice(hashIndex + 1) : undefined;

    const target = rawTarget.trim();
    if (target === '') continue;

    const link: Wikilink = { target, embed: match[1] === '!' };

    const section = rawSection?.trim();
    if (section) link.section = section;

    const label = rawLabel?.trim();
    if (label) link.label = label;

    links.push(link);
  }

  return links;
}
