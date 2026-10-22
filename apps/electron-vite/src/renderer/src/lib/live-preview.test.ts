import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vite-plus/test';

import { buildLivePreviewDecorations } from './live-preview';

interface Deco {
  from: number;
  to: number;
  kind: 'hide' | 'mark' | 'widget';
  className?: string;
  widget?: unknown;
}

/**
 * 指定ドキュメントの装飾を列挙する。既定では末尾の空行にカーソルを置き、
 * 1 行目を「非アクティブ」にして記法が隠れる状態を検証する。
 */
function decorationsFor(doc: string, cursor?: number): Deco[] {
  const full = `${doc}\n`;
  const state = EditorState.create({
    doc: full,
    selection: { anchor: cursor ?? full.length },
    extensions: [markdown({ base: markdownLanguage })],
  });
  const set = buildLivePreviewDecorations(state, [
    { from: 0, to: state.doc.length },
  ]);

  const result: Deco[] = [];
  for (let iter = set.iter(); iter.value; iter.next()) {
    const spec = iter.value.spec as {
      class?: string;
      widget?: unknown;
    };
    if (spec.class !== undefined) {
      result.push({
        from: iter.from,
        to: iter.to,
        kind: 'mark',
        className: spec.class,
      });
    } else if (spec.widget !== undefined) {
      result.push({
        from: iter.from,
        to: iter.to,
        kind: 'widget',
        widget: spec.widget,
      });
    } else {
      result.push({ from: iter.from, to: iter.to, kind: 'hide' });
    }
  }
  return result;
}

function hiddenRanges(doc: string, cursor?: number): Array<[number, number]> {
  return decorationsFor(doc, cursor)
    .filter((d) => d.kind === 'hide')
    .map((d) => [d.from, d.to]);
}

describe('buildLivePreviewDecorations', () => {
  it('hides emphasis markers on inactive lines', () => {
    // "This is **bold** text."
    expect(hiddenRanges('This is **bold** text.')).toEqual([
      [8, 10],
      [14, 16],
    ]);
  });

  it('hides strikethrough markers and styles the text', () => {
    const decos = decorationsFor('~~gone~~');
    expect(decos.filter((d) => d.kind === 'hide')).toEqual([
      { from: 0, to: 2, kind: 'hide' },
      { from: 6, to: 8, kind: 'hide' },
    ]);
    expect(decos.find((d) => d.kind === 'mark')).toMatchObject({
      from: 2,
      to: 6,
      className: 'cm-live-strike',
    });
  });

  it('hides inline code backticks and styles the content', () => {
    const decos = decorationsFor('`code`');
    expect(decos.find((d) => d.kind === 'mark')).toMatchObject({
      from: 1,
      to: 5,
      className: 'cm-live-inline-code',
    });
    expect(decos.filter((d) => d.kind === 'hide')).toEqual([
      { from: 0, to: 1, kind: 'hide' },
      { from: 5, to: 6, kind: 'hide' },
    ]);
  });

  it('hides header and blockquote markers', () => {
    expect(hiddenRanges('# Title')).toEqual([[0, 2]]);
    expect(hiddenRanges('> quote')).toEqual([[0, 2]]);
  });

  it('hides link syntax so only the label text remains', () => {
    const decos = decorationsFor('[text](https://x.y)');
    expect(decos.every((d) => d.kind === 'hide')).toBe(true);
    expect(decos).toEqual([
      { from: 0, to: 1, kind: 'hide' },
      { from: 5, to: 6, kind: 'hide' },
      { from: 6, to: 7, kind: 'hide' },
      { from: 7, to: 18, kind: 'hide' },
      { from: 18, to: 19, kind: 'hide' },
    ]);
  });

  it('handles emphasis nested inside a link label without overlap errors', () => {
    // `[**bold**](https://x.y)` — Link の隠し範囲と StrongEmphasis の
    // 隠し範囲が入れ子になるケース。順序制約で例外にならないことを確認する。
    expect(() => decorationsFor('[**bold**](https://x.y)')).not.toThrow();
  });

  it('handles emphasis nested inside strikethrough without overlap errors', () => {
    expect(() => decorationsFor('~~**bold**~~')).not.toThrow();
  });

  it('replaces unordered list markers with a bullet widget', () => {
    const decos = decorationsFor('- item');
    const widget = decos.find((d) => d.kind === 'widget');
    expect(widget).toMatchObject({ from: 0, to: 1 });
    expect(widget?.widget).toBeDefined();
  });

  it('keeps ordered list numbering visible', () => {
    expect(decorationsFor('1. one')).toEqual([]);
  });

  it('hides the task bullet and renders a checkbox widget', () => {
    const decos = decorationsFor('- [ ] todo');
    expect(decos.filter((d) => d.kind === 'hide')).toEqual([
      { from: 0, to: 1, kind: 'hide' },
    ]);
    expect(decos.find((d) => d.kind === 'widget')).toMatchObject({
      from: 2,
      to: 5,
    });
    expect(
      (decos.find((d) => d.kind === 'widget')?.widget as { checked: boolean })
        .checked,
    ).toBe(false);
  });

  it('marks a completed checkbox as checked', () => {
    const decos = decorationsFor('- [x] done');
    expect(
      (decos.find((d) => d.kind === 'widget')?.widget as { checked: boolean })
        .checked,
    ).toBe(true);
  });

  it('reveals raw syntax on the active line', () => {
    // カーソルを "**bold**" の行内 (index 11) に置く。
    expect(decorationsFor('This is **bold** text.', 11)).toEqual([]);
  });

  it('does not decorate fenced code blocks', () => {
    expect(decorationsFor('```js\nconst a = 1;\n```')).toEqual([]);
  });

  it('leaves images untouched (inline image rendering is out of scope)', () => {
    expect(decorationsFor('![alt](a.png)')).toEqual([]);
  });
});
