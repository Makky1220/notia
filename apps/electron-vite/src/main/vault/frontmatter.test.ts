import { describe, expect, it } from 'vite-plus/test';

import {
  parseFrontmatter,
  serializeFrontmatter,
  type ParseResult,
} from './frontmatter';

function expectOk(result: ParseResult): Extract<ParseResult, { ok: true }> {
  if (!result.ok) {
    throw new Error(`expected parse to succeed, got: ${result.reason}`);
  }
  return result;
}

const SAMPLE = [
  '---',
  'id: 6f1c2f10-1111-4222-8333-444455556666',
  'tags: [work, 企画]',
  'created: 1728000000000',
  'updated: 1728000000100',
  'deleted: 1728000000200',
  'aliases: [memo, 個人]',
  '---',
  'body text',
  '',
].join('\n');

describe('parseFrontmatter', () => {
  it('round-trips a full frontmatter block byte-for-byte', () => {
    const parsed = expectOk(parseFrontmatter(SAMPLE));

    expect(parsed.present).toBe(true);
    expect(serializeFrontmatter(parsed.data, parsed.body)).toBe(SAMPLE);

    // parse → serialize → parse settles immediately
    const again = expectOk(
      parseFrontmatter(serializeFrontmatter(parsed.data, parsed.body)),
    );
    expect(again.data).toEqual(parsed.data);
    expect(again.body).toBe(parsed.body);
  });

  it('preserves unknown keys with their original order', () => {
    const text = '---\nid: n1\naliases: [memo]\nsource: external\n---\nbody\n';
    const parsed = expectOk(parseFrontmatter(text));

    expect(Object.keys(parsed.data)).toEqual(['id', 'aliases', 'source']);
    expect(parsed.data.aliases).toEqual(['memo']);
    expect(parsed.data.source).toBe('external');
    expect(serializeFrontmatter(parsed.data, parsed.body)).toBe(text);
  });

  it('reports present:false for input without frontmatter', () => {
    const parsed = expectOk(parseFrontmatter('# Title\n\nJust a body\n'));

    expect(parsed.present).toBe(false);
    expect(parsed.data).toEqual({});
    expect(parsed.body).toBe('# Title\n\nJust a body\n');
  });

  it('accepts CRLF and keeps the body verbatim', () => {
    const text =
      '---\r\nid: n1\r\ntags: [a]\r\n---\r\nline one\r\nline two\r\n';
    const parsed = expectOk(parseFrontmatter(text));

    expect(parsed.present).toBe(true);
    expect(parsed.data).toEqual({ id: 'n1', tags: ['a'] });
    expect(parsed.body).toBe('line one\r\nline two\r\n');
    // only the fence lines are normalized to LF
    expect(serializeFrontmatter(parsed.data, parsed.body)).toBe(
      '---\nid: n1\ntags: [a]\n---\nline one\r\nline two\r\n',
    );
  });

  it('strips a leading UTF-8 BOM', () => {
    const withFrontmatter = expectOk(
      parseFrontmatter('\uFEFF---\nid: n1\n---\nbody'),
    );
    expect(withFrontmatter.data).toEqual({ id: 'n1' });
    expect(withFrontmatter.body).toBe('body');

    const plain = expectOk(parseFrontmatter('\uFEFF# no frontmatter'));
    expect(plain.present).toBe(false);
    expect(plain.body).toBe('# no frontmatter');
  });

  it('rejects an unclosed fence without throwing', () => {
    const result = parseFrontmatter('---\nid: n1\nno closing fence');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toMatch(/unclosed/i);
  });

  it('rejects a fence that does not start on line 1', () => {
    const result = parseFrontmatter('intro text\n---\nid: n1\n---\nbody\n');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toMatch(/line 1/);
  });

  it('rejects a malformed data line', () => {
    const result = parseFrontmatter(
      '---\nid: n1\nnot a valid line\n---\nbody\n',
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toMatch(/malformed/i);
  });

  it('reads all three tags syntaxes as string[]', () => {
    const inline = expectOk(parseFrontmatter('---\ntags: [work, 企画]\n---\n'));
    const scalar = expectOk(parseFrontmatter('---\ntags: work\n---\n'));
    const block = expectOk(
      parseFrontmatter('---\ntags:\n  - work\n  - 企画\n---\n'),
    );

    expect(inline.data.tags).toEqual(['work', '企画']);
    expect(scalar.data.tags).toEqual(['work']);
    expect(block.data.tags).toEqual(['work', '企画']);

    // every form serializes into something that parses back identically
    for (const parsed of [inline, scalar, block]) {
      const text = serializeFrontmatter(parsed.data, parsed.body);
      const again = expectOk(parseFrontmatter(text));
      expect(again.data).toEqual(parsed.data);
    }
  });

  it('reads integers as numbers', () => {
    const parsed = expectOk(
      parseFrontmatter(
        '---\ncreated: 1728000000000\nupdated: 1728000000100\ndeleted: 1728000000200\n---\n',
      ),
    );

    expect(parsed.data.created).toBe(1728000000000);
    expect(parsed.data.updated).toBe(1728000000100);
    expect(parsed.data.deleted).toBe(1728000000200);
    expect(typeof parsed.data.created).toBe('number');
    expect(serializeFrontmatter(parsed.data, parsed.body)).toContain(
      'created: 1728000000000',
    );
  });

  it('reads Japanese and double quoted values', () => {
    const parsed = expectOk(
      parseFrontmatter(
        '---\nnote_ja: 企画メモ\nsummary: "Hello: World"\nquoted_num: "0123"\nplain: hello world\n---\nbody\n',
      ),
    );

    expect(parsed.data.note_ja).toBe('企画メモ');
    expect(parsed.data.summary).toBe('Hello: World');
    expect(parsed.data.quoted_num).toBe('0123');
    expect(parsed.data.plain).toBe('hello world');

    // values that do not need quotes are written unquoted; values that do
    // keep them — either way the data survives a second round-trip
    const again = expectOk(
      parseFrontmatter(serializeFrontmatter(parsed.data, parsed.body)),
    );
    expect(again.data).toEqual(parsed.data);
  });

  it('omits deleted when it is null or undefined', () => {
    expect(serializeFrontmatter({ id: 'n1', deleted: null }, 'body')).toBe(
      '---\nid: n1\n---\nbody',
    );
    expect(serializeFrontmatter({ id: 'n1', deleted: undefined }, 'body')).toBe(
      '---\nid: n1\n---\nbody',
    );

    // an empty `deleted:` line reads back as null and disappears on write
    const parsed = expectOk(
      parseFrontmatter('---\nid: n1\ndeleted:\n---\nbody'),
    );
    expect(parsed.data.deleted).toBeNull();
    expect(serializeFrontmatter(parsed.data, parsed.body)).toBe(
      '---\nid: n1\n---\nbody',
    );
  });

  it('returns the body unchanged when there is nothing to write', () => {
    expect(serializeFrontmatter({}, 'body')).toBe('body');
    expect(serializeFrontmatter({ deleted: null }, 'body')).toBe('body');
  });

  it('preserves the body byte-for-byte', () => {
    const body =
      '## Head\r\n\r\n- item with trailing space \n\n---\n\n```\ncode\n```\n\n日本語 ✓\n';
    const text = `---\nid: n1\n---\n${body}`;
    const parsed = expectOk(parseFrontmatter(text));

    expect(parsed.body).toBe(body);
    expect(serializeFrontmatter(parsed.data, parsed.body)).toBe(text);
  });
});
