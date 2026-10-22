import { describe, expect, it } from 'vite-plus/test';

import { extractWikilinks, stripCodeSegments } from './wikilink';

describe('extractWikilinks', () => {
  it('extracts a plain target without optional keys', () => {
    const [link] = extractWikilinks('[[A]]');
    expect(link).toEqual({ target: 'A', embed: false });
    expect(Object.keys(link)).toEqual(['target', 'embed']);
  });

  it('extracts a label', () => {
    const [link] = extractWikilinks('[[A|label]]');
    expect(link).toEqual({ target: 'A', label: 'label', embed: false });
  });

  it('extracts a section', () => {
    const [link] = extractWikilinks('[[A#section]]');
    expect(link).toEqual({ target: 'A', section: 'section', embed: false });
  });

  it('extracts a section and a label together', () => {
    const [link] = extractWikilinks('[[A#section|label]]');
    expect(link).toEqual({
      target: 'A',
      section: 'section',
      label: 'label',
      embed: false,
    });
  });

  it('marks embeds when preceded by a bang', () => {
    const [link] = extractWikilinks('![[A]]');
    expect(link).toEqual({ target: 'A', embed: true });
  });

  it('trims target, section, and label', () => {
    const [link] = extractWikilinks('[[  A  #  sec  |  lbl  ]]');
    expect(link).toEqual({
      target: 'A',
      section: 'sec',
      label: 'lbl',
      embed: false,
    });
  });

  it('omits empty section and label parts', () => {
    const [withHash, withPipe] = extractWikilinks('[[A#]] [[B|]]');
    expect(withHash).toEqual({ target: 'A', embed: false });
    expect(Object.keys(withHash)).toEqual(['target', 'embed']);
    expect(withPipe).toEqual({ target: 'B', embed: false });
    expect(Object.keys(withPipe)).toEqual(['target', 'embed']);
  });

  it('splits on the first pipe and the first hash only', () => {
    const [link] = extractWikilinks('[[a#b#c|d|e]]');
    expect(link).toEqual({
      target: 'a',
      section: 'b#c',
      label: 'd|e',
      embed: false,
    });
  });

  it('keeps multiple links on one line in document order', () => {
    const links = extractWikilinks('[[A]] then [[B]] then ![[C]]');
    expect(links.map((l) => l.target)).toEqual(['A', 'B', 'C']);
    expect(links.map((l) => l.embed)).toEqual([false, false, true]);
  });

  it('keeps links across lines in document order', () => {
    const input = ['[[A]]', 'plain text', '![[B|b]]', '[[C#s]]'].join('\n');
    const links = extractWikilinks(input);
    expect(links).toEqual([
      { target: 'A', embed: false },
      { target: 'B', label: 'b', embed: true },
      { target: 'C', section: 's', embed: false },
    ]);
  });

  it('excludes links inside a backtick fence', () => {
    const input = [
      'before [[keep]]',
      '```',
      '[[skip]]',
      '```',
      'after [[tail]]',
    ].join('\n');
    expect(extractWikilinks(input).map((l) => l.target)).toEqual([
      'keep',
      'tail',
    ]);
  });

  it('excludes links inside a tilde fence', () => {
    const input = ['~~~', '[[skip]]', '~~~', '[[tail]]'].join('\n');
    expect(extractWikilinks(input).map((l) => l.target)).toEqual(['tail']);
  });

  it('treats an unterminated fence as code to end of input', () => {
    const input = [
      'before [[keep]]',
      '```js',
      '[[skip]]',
      'still code [[nope]]',
    ].join('\n');
    expect(extractWikilinks(input).map((l) => l.target)).toEqual(['keep']);
  });

  it('excludes links inside single-backtick inline code', () => {
    expect(extractWikilinks('`[[A]]`')).toEqual([]);
    expect(
      extractWikilinks('see `[[A]]` but [[B]]').map((l) => l.target),
    ).toEqual(['B']);
  });

  it('excludes links inside multi-backtick inline code', () => {
    expect(extractWikilinks('``[[A]]``')).toEqual([]);
    expect(
      extractWikilinks('``a `[[A]]` b`` [[B]]').map((l) => l.target),
    ).toEqual(['B']);
  });

  it('extracts links from list items, blockquotes, and headings', () => {
    const input = ['# [[Heading]]', '- [[Item]]', '> [[Quote]]'].join('\n');
    expect(extractWikilinks(input).map((l) => l.target)).toEqual([
      'Heading',
      'Item',
      'Quote',
    ]);
  });

  it('skips an empty [[]]', () => {
    expect(extractWikilinks('[[]] [[A]]').map((l) => l.target)).toEqual(['A']);
  });

  it('handles a malformed [[a[b]] deterministically', () => {
    // The target character class excludes `]`, so `[` is kept in the target.
    expect(extractWikilinks('[[a[b]]')).toEqual([
      { target: 'a[b', embed: false },
    ]);
  });

  it('preserves case sensitivity', () => {
    expect(extractWikilinks('[[Note]] [[note]]').map((l) => l.target)).toEqual([
      'Note',
      'note',
    ]);
  });

  it('returns an empty array when there are no links', () => {
    expect(extractWikilinks('non-empty text with no links')).toEqual([]);
  });
});

describe('extractWikilinks with non-ASCII targets', () => {
  it('extracts a Japanese target without optional keys', () => {
    const [link] = extractWikilinks('[[日本語ノート]]');
    expect(link).toEqual({ target: '日本語ノート', embed: false });
    expect(Object.keys(link)).toEqual(['target', 'embed']);
  });

  it('extracts a Japanese target with a label containing an emoji', () => {
    const [link] = extractWikilinks('[[企画/2026年計画|年間😀]]');
    expect(link).toEqual({
      target: '企画/2026年計画',
      label: '年間😀',
      embed: false,
    });
  });

  it('marks an emoji target as an embed', () => {
    const [link] = extractWikilinks('![[メモ😀]]');
    expect(link).toEqual({ target: 'メモ😀', embed: true });
  });

  it('extracts a Japanese target with an emoji section', () => {
    const [link] = extractWikilinks('[[タイトル#見出し😀]]');
    expect(link).toEqual({
      target: 'タイトル',
      section: '見出し😀',
      embed: false,
    });
  });
});

describe('stripCodeSegments', () => {
  it('returns an empty string for empty input', () => {
    expect(stripCodeSegments('')).toBe('');
  });

  it('preserves whitespace-only input', () => {
    expect(stripCodeSegments('  \n\t\n ')).toBe('  \n\t\n ');
  });

  it('leaves plain text unchanged', () => {
    expect(stripCodeSegments('plain [[A]] text')).toBe('plain [[A]] text');
  });

  it('preserves newline count and total length', () => {
    const input = 'a `b` c\n```js\nconst x = [[Y]];\n```\nd';
    const output = stripCodeSegments(input);

    expect(output.length).toBe(input.length);
    expect(output.split('\n').length).toBe(input.split('\n').length);
    expect((output.match(/\n/g) ?? []).length).toBe(
      (input.match(/\n/g) ?? []).length,
    );
    expect(output).not.toContain('`');
    expect(output).not.toContain('[[');
    expect(output.endsWith('d')).toBe(true);
  });

  it('blanks the whole fenced block including fence lines', () => {
    const lines = ['```js', 'const x = 1;', '```'];
    const output = stripCodeSegments(lines.join('\n'));
    expect(output).toBe(
      lines.map((line) => ' '.repeat(line.length)).join('\n'),
    );
    expect(lines.join('\n').length).toBe(output.length);
  });

  it('blanks inline code spans of matching backtick runs', () => {
    expect(stripCodeSegments('x`y`z')).toBe('x   z');
    expect(stripCodeSegments('x``y``z')).toBe('x     z');
  });

  it('closes a fence only with the same character', () => {
    const tildeInsideBackticks = [
      '```',
      '[[inside]]',
      '~~~',
      '[[also inside]]',
      '```',
      '[[outside]]',
    ].join('\n');
    expect(extractWikilinks(tildeInsideBackticks).map((l) => l.target)).toEqual(
      ['outside'],
    );
  });

  it('does not close a fence with a shorter run', () => {
    const shorterClosing = ['````', '[[inside]]', '```', '[[outside]]'].join(
      '\n',
    );
    expect(extractWikilinks(shorterClosing)).toEqual([]);
  });

  it('closes a fence with a longer run of the same character', () => {
    const longerClosing = ['```', '[[inside]]', '`````', '[[outside]]'].join(
      '\n',
    );
    expect(extractWikilinks(longerClosing).map((l) => l.target)).toEqual([
      'outside',
    ]);
  });
});
