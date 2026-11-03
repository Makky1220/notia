import {
  CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { LanguageDescription } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vite-plus/test';

import { codeKeywordCompletionSource } from './code-block-keywords';

function createState(doc: string): EditorState {
  return EditorState.create({
    doc,
    extensions: [
      markdown({ base: markdownLanguage, codeLanguages: languages }),
    ],
  });
}

function completionsFor(
  value: string,
  word: string,
  explicit = true,
): CompletionResult | null {
  const state = createState(value);
  const pos = value.indexOf(word) + word.length;
  return codeKeywordCompletionSource(
    new CompletionContext(state, pos, explicit),
  ) as CompletionResult | null;
}

function labelsFor(value: string, word: string): string[] {
  return (
    completionsFor(value, word)?.options.map((option) => option.label) ?? []
  );
}

describe('codeKeywordCompletionSource', () => {
  it('completes Java keywords', () => {
    const labels = labelsFor('```java\npub\n```\n', 'pub');
    expect(labels).toContain('public');
  });

  it('completes Rust macros and snippets', () => {
    const labels = labelsFor('```rust\npri\n```\n', 'pri');
    expect(labels).toContain('println!');
  });

  it('completes C preprocessor directives', () => {
    const labels = labelsFor('```c\n#inc\n```\n', '#inc');
    expect(labels.some((label) => label.startsWith('#include'))).toBe(true);
  });

  it('completes Dockerfile instructions', () => {
    const labels = labelsFor('```dockerfile\nFR\n```\n', 'FR');
    expect(labels).toContain('FROM');
  });

  it('completes LaTeX commands', () => {
    const labels = labelsFor('```tex\n\\sec\n```\n', '\\sec');
    expect(labels).toContain('\\section');
  });

  it('completes JSON literals', () => {
    const labels = labelsFor('```json\ntru\n```\n', 'tru');
    expect(labels).toContain('true');
  });

  it('returns null outside fenced code blocks', () => {
    expect(completionsFor('pub\n', 'pub')).toBeNull();
  });

  it('returns null inside inline code', () => {
    expect(completionsFor('`pub`\n', 'pub')).toBeNull();
  });

  it('returns null for unknown languages', () => {
    expect(completionsFor('```foobar\npub\n```\n', 'pub')).toBeNull();
  });

  it('returns null for fences without a language', () => {
    expect(completionsFor('```\npub\n```\n', 'pub')).toBeNull();
  });

  it('does not complete inside strings', async () => {
    const java = LanguageDescription.matchLanguageName(languages, 'java', true);
    expect(java).not.toBeNull();
    await java!.load();

    const value = '```java\n"pub"\n```\n';
    expect(completionsFor(value, 'pub')).toBeNull();
  });
});
