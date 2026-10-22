import {
  CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vite-plus/test';

import {
  isInsideFencedCode,
  languageCompletionSource,
} from './code-block-completion';

const doc = [
  '# Title',
  '',
  '```js',
  'const x = 1;',
  '```',
  '',
  'plain text',
  '',
  'inline `code` here',
].join('\n');

const fencePos = doc.indexOf('const x') + 'const '.length;
const plainPos = doc.indexOf('plain');
const inlinePos = doc.indexOf('`code`') + 1;

function createState(extra: readonly unknown[] = []): EditorState {
  return EditorState.create({
    doc,
    extensions: [
      markdown({ base: markdownLanguage }),
      ...(extra as import('@codemirror/state').Extension[]),
    ],
  });
}

describe('isInsideFencedCode', () => {
  const state = createState();

  it('is true inside a fenced code block', () => {
    expect(isInsideFencedCode(state, fencePos)).toBe(true);
  });

  it('is false in plain paragraph text', () => {
    expect(isInsideFencedCode(state, plainPos)).toBe(false);
  });

  it('is false inside inline code', () => {
    expect(isInsideFencedCode(state, inlinePos)).toBe(false);
  });
});

describe('languageCompletionSource', () => {
  const fakeSource: CompletionSource = () => ({
    from: 0,
    options: [{ label: 'foo' }, { label: 'bar' }],
  });

  const state = createState([
    EditorState.languageData.of(() => [{ autocomplete: fakeSource }]),
  ]);

  it('delegates to registered language completion sources inside a fence', () => {
    const result = languageCompletionSource(
      new CompletionContext(state, fencePos, false),
    ) as CompletionResult | null;
    expect(result?.options.map((option) => option.label)).toEqual([
      'foo',
      'bar',
    ]);
  });

  it('returns null outside a fenced code block', () => {
    const result = languageCompletionSource(
      new CompletionContext(state, plainPos, false),
    );
    expect(result).toBeNull();
  });
});
