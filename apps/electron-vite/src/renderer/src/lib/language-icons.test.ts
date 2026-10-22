import { describe, expect, it } from 'vite-plus/test';

import { resolveCodeLanguage } from './code-language';
import { LANGUAGE_ICONS, languageIcon } from './language-icons';

describe('LANGUAGE_ICONS', () => {
  it('maps only ids that resolveCodeLanguage knows', () => {
    for (const id of Object.keys(LANGUAGE_ICONS)) {
      expect(resolveCodeLanguage(id), id).toMatchObject({ id, known: true });
    }
  });

  it('every entry carries a title and a non-empty svg path', () => {
    for (const [id, icon] of Object.entries(LANGUAGE_ICONS)) {
      expect(icon.title, id).not.toBe('');
      expect(icon.path, id).toMatch(/^[Mm][\d.-]/);
    }
  });

  it('resolves brand-accurate logos for aliased language ids', () => {
    expect(languageIcon('jsx')?.title).toBe('React');
    expect(languageIcon('tsx')?.title).toBe('TypeScript');
    expect(languageIcon('cpp')?.title).toBe('C++');
    expect(languageIcon('tex')?.title).toBe('LaTeX');
    expect(languageIcon('vue')?.title).toBe('Vue.js');
    expect(languageIcon('scss')?.title).toBe('Sass');
    expect(languageIcon('html')?.title).toBe('HTML5');
  });

  it('keeps languages without a brand-accurate logo on the monogram fallback', () => {
    // no simple-icons entry, or the slug belongs to a different brand (shell)
    for (const id of [
      'java',
      'csharp',
      'shell',
      'sql',
      'ini',
      'diff',
      'text',
    ]) {
      expect(languageIcon(id), id).toBeUndefined();
    }
    expect(languageIcon('foobar')).toBeUndefined();
  });

  it('shares a logo only where the brands are identical', () => {
    const byPath = new Map<string, string[]>();
    for (const [id, icon] of Object.entries(LANGUAGE_ICONS)) {
      byPath.set(icon.path, [...(byPath.get(icon.path) ?? []), id]);
    }
    const shared = [...byPath.values()].filter((ids) => ids.length > 1);
    expect(shared).toHaveLength(2);
    expect(shared).toEqual(
      expect.arrayContaining([
        expect.arrayContaining(['sass', 'scss']),
        expect.arrayContaining(['tsx', 'typescript']),
      ]),
    );
  });
});
