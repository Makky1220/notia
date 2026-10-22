/**
 * Minimal YAML-subset frontmatter for file-based markdown notes.
 *
 * ```text
 * ---
 * id: 6f1c2f10-1111-4222-8333-444455556666
 * tags: [work, 企画]
 * created: 1728000000000
 * updated: 1728000000100
 * deleted: 1728000000200
 * ---
 * body text
 * ```
 *
 * - Scalars are strings and integers (epoch milliseconds). `"double quoted"`
 *   values are unquoted on read; quoting is what keeps a numeric-looking
 *   string a string.
 * - `tags` accepts an inline list `[a, b]`, a single scalar `a`, or a block
 *   list (`tags:` followed by `  - item` lines). All three read back as
 *   `string[]` and serialize as an inline list.
 * - Unknown keys (e.g. `aliases:`) survive parse → serialize in their
 *   original order.
 * - `title` is intentionally never written: the note title is the filename
 *   elsewhere.
 * - `deleted` is omitted when null/undefined; a `key: null` line is kept for
 *   other null-valued keys so they are not silently dropped.
 * - Reading strips a leading UTF-8 BOM and accepts CRLF; serializing always
 *   writes LF and preserves the body byte-for-byte.
 * - `parseFrontmatter` never throws: an unclosed fence, a fence that does not
 *   start on line 1, or a malformed data line yields `{ ok: false, reason }`.
 */

export interface FrontmatterData {
  id?: string;
  tags?: string[];
  created?: number;
  updated?: number;
  deleted?: number | null;
  [key: string]: unknown;
}

export type ParseResult =
  | { ok: true; present: boolean; data: FrontmatterData; body: string }
  | { ok: false; reason: string };

type DataResult =
  | { ok: true; data: FrontmatterData }
  | { ok: false; reason: string };

type Scalar = string | number | null;

const FENCE = '---';
const BOM = '\uFEFF';
const KEY_PATTERN = /^([A-Za-z0-9_][A-Za-z0-9_-]*):[ \t]*(.*)$/;
const LIST_ITEM_PATTERN = /^\s*-\s+(.*)$/;
const INTEGER_PATTERN = /^-?\d+$/;
const INLINE_LIST_PATTERN = /^\[.*\]$/s;
const UNCLOSED_REASON =
  'unclosed frontmatter fence: no closing "---" line found';

export function parseFrontmatter(text: string): ParseResult {
  const source = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  const firstBreak = source.indexOf('\n');
  const firstLineEnd = firstBreak === -1 ? source.length : firstBreak;
  const firstLine = stripCarriageReturn(source.slice(0, firstLineEnd));

  if (firstLine !== FENCE) {
    // A fence that does not open the file is a broken file, not a note
    // without frontmatter.
    if (firstBreak !== -1 && findFenceLine(source, firstBreak + 1) !== null) {
      return { ok: false, reason: 'frontmatter fence must start on line 1' };
    }
    return { ok: true, present: false, data: {}, body: source };
  }

  const closing =
    firstBreak === -1 ? null : findFenceLine(source, firstBreak + 1);
  if (closing === null) {
    return { ok: false, reason: UNCLOSED_REASON };
  }

  const parsed = parseDataLines(source.slice(firstBreak + 1, closing.start));
  if (!parsed.ok) return parsed;

  return {
    ok: true,
    present: true,
    data: parsed.data,
    body: source.slice(closing.bodyStart),
  };
}

export function serializeFrontmatter(
  data: FrontmatterData,
  body: string,
): string {
  const lines: string[] = [];

  for (const key of Object.keys(data)) {
    const value = data[key];
    if (value === undefined) continue;
    if (value === null) {
      // The trash marker is absent rather than null; other null keys keep an
      // explicit line so unknown keys are never dropped.
      if (key === 'deleted') continue;
      lines.push(`${key}: null`);
      continue;
    }
    lines.push(`${key}: ${formatValue(value)}`);
  }

  if (lines.length === 0) return body;
  return `${FENCE}\n${lines.join('\n')}\n${FENCE}\n${body}`;
}

/** Locate the first `---` line at or after `from`; null when there is none. */
function findFenceLine(
  source: string,
  from: number,
): { start: number; bodyStart: number } | null {
  let position = from;
  while (position <= source.length) {
    const lineBreak = source.indexOf('\n', position);
    const lineEnd = lineBreak === -1 ? source.length : lineBreak;
    if (stripCarriageReturn(source.slice(position, lineEnd)) === FENCE) {
      return {
        start: position,
        bodyStart: lineBreak === -1 ? source.length : lineBreak + 1,
      };
    }
    if (lineBreak === -1) return null;
    position = lineBreak + 1;
  }
  return null;
}

function stripCarriageReturn(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function parseDataLines(dataText: string): DataResult {
  const data: FrontmatterData = {};
  let lastKey: string | null = null;

  for (const line of dataText.split(/\r?\n/)) {
    if (line.trim() === '') continue;

    const listItem = LIST_ITEM_PATTERN.exec(line);
    if (listItem !== null) {
      if (lastKey === null) return malformed(line);
      const item = unquote(listItem[1].trim());
      if (item !== '') appendItem(data, lastKey, item);
      continue;
    }

    const pair = KEY_PATTERN.exec(line);
    if (pair === null) return malformed(line);

    const key = pair[1];
    const value = readValue(pair[2]);
    data[key] = key === 'tags' ? normalizeTags(value) : value;
    lastKey = key;
  }

  return { ok: true, data };
}

function malformed(line: string): DataResult {
  return {
    ok: false,
    reason: `malformed frontmatter line: ${JSON.stringify(line)}`,
  };
}

/** Block-list items append to the key they fall under, whatever it held. */
function appendItem(data: FrontmatterData, key: string, item: string): void {
  const current = data[key];
  if (Array.isArray(current)) {
    current.push(item);
  } else if (current === null || current === undefined) {
    data[key] = [item];
  } else {
    data[key] = [current, item];
  }
}

function normalizeTags(value: Scalar | string[]): string[] | null {
  if (Array.isArray(value)) return value;
  if (value === null) return null;
  return [String(value)];
}

function readValue(raw: string): Scalar | string[] {
  const value = raw.trim();
  if (value === '') return null;
  if (value === 'null' || value === '~') return null;
  if (INLINE_LIST_PATTERN.test(value))
    return readInlineList(value.slice(1, -1));
  if (isDoubleQuoted(value)) return unescapeQuoted(value.slice(1, -1));
  if (INTEGER_PATTERN.test(value)) return Number(value);
  return value;
}

/** Split `[a, "b, c"]` on commas that are not inside quotes. */
function readInlineList(inner: string): string[] {
  const items: string[] = [];
  let current = '';
  let quote: string | null = null;

  for (const char of inner) {
    if (quote !== null) {
      current += char;
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
      current += char;
    } else if (char === ',') {
      items.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  items.push(current);

  return items
    .map((item) => unquote(item.trim()))
    .filter((item) => item !== '');
}

function isDoubleQuoted(value: string): boolean {
  return value.length >= 2 && value.startsWith('"') && value.endsWith('"');
}

function unquote(value: string): string {
  return isDoubleQuoted(value) ? unescapeQuoted(value.slice(1, -1)) : value;
}

function unescapeQuoted(raw: string): string {
  return raw.replace(/\\(.)/g, (_match, escaped: string) => {
    switch (escaped) {
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      case '"':
        return '"';
      case '\\':
        return '\\';
      default:
        return `\\${escaped}`;
    }
  });
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return formatString(value);
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(formatListItem).join(', ')}]`;
  }
  return formatString(stringify(value));
}

function formatListItem(item: unknown): string {
  if (typeof item !== 'string') return formatValue(item);
  // An unquoted comma would split the item when it is read back.
  return needsQuotes(item) || item.includes(',') ? quote(item) : item;
}

function formatString(value: string): string {
  return needsQuotes(value) ? quote(value) : value;
}

function needsQuotes(value: string): boolean {
  if (value === '') return true;
  if (value !== value.trim()) return true;
  // These would read back as an integer, null, or inline list otherwise.
  if (INTEGER_PATTERN.test(value)) return true;
  if (value === 'null' || value === '~') return true;
  if (/[\n\r\t]/.test(value)) return true;
  if (value.startsWith('"')) return true;
  return INLINE_LIST_PATTERN.test(value);
}

function quote(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  return `"${escaped}"`;
}

/** Out-of-contract nested structures become JSON text, never "[object Object]". */
function stringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
