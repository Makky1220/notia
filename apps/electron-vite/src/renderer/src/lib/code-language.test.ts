import { describe, expect, it } from 'vite-plus/test';

import { resolveCodeLanguage } from './code-language';

describe('resolveCodeLanguage', () => {
  it('returns null for empty, blank, or missing info', () => {
    expect(resolveCodeLanguage('')).toBeNull();
    expect(resolveCodeLanguage('   ')).toBeNull();
    expect(resolveCodeLanguage(null)).toBeNull();
    expect(resolveCodeLanguage(undefined)).toBeNull();
  });

  it('resolves canonical ids', () => {
    expect(resolveCodeLanguage('typescript')).toMatchObject({
      id: 'typescript',
      label: 'TypeScript',
      known: true,
    });
    expect(resolveCodeLanguage('html')).toMatchObject({
      id: 'html',
      label: 'HTML',
      known: true,
    });
  });

  it('resolves aliases case-insensitively', () => {
    expect(resolveCodeLanguage('JS')).toMatchObject({ id: 'javascript' });
    expect(resolveCodeLanguage('ts')).toMatchObject({ id: 'typescript' });
    expect(resolveCodeLanguage('py')).toMatchObject({ id: 'python' });
    expect(resolveCodeLanguage('sh')).toMatchObject({ id: 'shell' });
    expect(resolveCodeLanguage('bash')).toMatchObject({ id: 'shell' });
    expect(resolveCodeLanguage('yml')).toMatchObject({ id: 'yaml' });
    expect(resolveCodeLanguage('golang')).toMatchObject({ id: 'go' });
    expect(resolveCodeLanguage('md')).toMatchObject({ id: 'markdown' });
  });

  it('handles symbols in language names', () => {
    expect(resolveCodeLanguage('c++')).toMatchObject({ id: 'cpp' });
    expect(resolveCodeLanguage('c#')).toMatchObject({ id: 'csharp' });
  });

  it('uses only the first token of an info string', () => {
    expect(resolveCodeLanguage('ts title="example"')).toMatchObject({
      id: 'typescript',
    });
    expect(resolveCodeLanguage('js {1,3}')).toMatchObject({ id: 'javascript' });
    expect(resolveCodeLanguage('{.python}')).toMatchObject({ id: 'python' });
  });

  it('carries no per-language color — badges paint with theme text color', () => {
    expect(resolveCodeLanguage('typescript')).not.toHaveProperty('color');
    expect(resolveCodeLanguage('foobar')).not.toHaveProperty('color');
  });

  it('falls back to a plain badge for unknown languages', () => {
    expect(resolveCodeLanguage('foobar')).toEqual({
      id: 'foobar',
      label: 'foobar',
      mono: 'FOO',
      known: false,
    });
    expect(resolveCodeLanguage('MyLang')).toMatchObject({
      label: 'MyLang',
      mono: 'MYL',
      known: false,
    });
  });
});
