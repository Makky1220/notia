import {
  CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vite-plus/test';

import {
  fencedCodeAt,
  fencedCodeInfoAt,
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

function createDocState(value: string): EditorState {
  return EditorState.create({
    doc: value,
    extensions: [
      markdown({ base: markdownLanguage, codeLanguages: languages }),
    ],
  });
}

describe('fencedCodeAt', () => {
  const state = createState();

  it('returns the info string inside a fenced code block', () => {
    expect(fencedCodeAt(state, fencePos)).toEqual({ info: 'js' });
    expect(fencedCodeInfoAt(state, fencePos)).toBe('js');
  });

  it('returns null in plain paragraph text', () => {
    expect(fencedCodeAt(state, plainPos)).toBeNull();
    expect(fencedCodeInfoAt(state, plainPos)).toBeNull();
  });

  it('returns null inside inline code', () => {
    expect(fencedCodeAt(state, inlinePos)).toBeNull();
  });

  it('reports an empty info string for indented code blocks', () => {
    const indentedDoc = '```js\nconst x = 1;\n```\n\n    indented\n';
    const indentedState = createDocState(indentedDoc);
    const pos = indentedDoc.indexOf('indented') + 2;
    expect(fencedCodeAt(indentedState, pos)).toEqual({ info: null });
  });
});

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

  it('treats autocomplete language data arrays as completion options', () => {
    const keywordState = createState([
      EditorState.languageData.of(() => [{ autocomplete: ['alpha', 'beta'] }]),
    ]);
    const result = languageCompletionSource(
      new CompletionContext(keywordState, fencePos, true),
    ) as CompletionResult | null;
    expect(result?.options.map((option) => option.label)).toEqual([
      'alpha',
      'beta',
    ]);
  });

  it('keeps filtering enabled when one source returns no options', () => {
    const withOptions: CompletionSource = () => ({
      from: fencePos,
      options: [{ label: 'print' }],
    });
    const empty: CompletionSource = () => ({ from: fencePos, options: [] });
    const keywordState = createState([
      EditorState.languageData.of(() => [
        { autocomplete: withOptions },
        { autocomplete: empty },
      ]),
    ]);

    const result = languageCompletionSource(
      new CompletionContext(keywordState, fencePos, true),
    ) as CompletionResult | null;

    expect(result?.options.map((option) => option.label)).toEqual(['print']);
    expect(result?.filter).not.toBe(false);
  });

  it('falls back to the fence language when only markdown HTML data is registered', async () => {
    const value = '```go\nfun\n```\n';
    const goState = createDocState(value);
    const result = (await languageCompletionSource(
      new CompletionContext(goState, value.indexOf('fun') + 3, true),
    )) as CompletionResult | null;

    expect(result?.options.some((option) => option.label === 'func')).toBe(
      true,
    );
  });

  it('loads built-in completion for a Python fence', async () => {
    const description = LanguageDescription.matchLanguageName(
      languages,
      'python',
      true,
    );
    expect(description).not.toBeNull();
    await description!.load();

    const value = '```python\npri\n```\n';
    const pyState = createDocState(value);
    const result = (await languageCompletionSource(
      new CompletionContext(pyState, value.indexOf('pri') + 3, true),
    )) as CompletionResult | null;

    expect(result?.options.some((option) => option.label === 'print')).toBe(
      true,
    );
  });

  it('loads built-in completion for a TypeScript fence', async () => {
    const description = LanguageDescription.matchLanguageName(
      languages,
      'typescript',
      true,
    );
    expect(description).not.toBeNull();
    await description!.load();

    const value = '```ts\ncon\n```\n';
    const tsState = createDocState(value);
    const result = (await languageCompletionSource(
      new CompletionContext(tsState, value.indexOf('con') + 3, true),
    )) as CompletionResult | null;

    expect(result?.options.some((option) => option.label === 'const')).toBe(
      true,
    );
  });
});
