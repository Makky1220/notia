import { describe, expect, it } from 'vitest';

import {
  badgeTextColor,
  LANGUAGE_BADGE_COLOR,
  resolveCodeLanguage,
} from './code-language';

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

describe('badgeTextColor', () => {
  it('draws the unified badge chip color in white', () => {
    // every badge uses LANGUAGE_BADGE_COLOR, so this is the pairing the app
    // actually renders — white clears the WCAG 3:1 non-text minimum on it
    expect(badgeTextColor(LANGUAGE_BADGE_COLOR)).toBe('#ffffff');
  });

  it('returns dark text for light backgrounds', () => {
    expect(badgeTextColor('#f7df1e')).toBe('#111111');
    expect(badgeTextColor('#ffffff')).toBe('#111111');
  });

  it('returns white text for dark backgrounds', () => {
    expect(badgeTextColor('#3178c6')).toBe('#ffffff');
    expect(badgeTextColor('#111111')).toBe('#ffffff');
  });

  it('switches to dark text when white falls below 3:1', () => {
    expect(badgeTextColor('#41b883')).toBe('#111111');
    expect(badgeTextColor('#e38c00')).toBe('#111111');
    expect(badgeTextColor('#00add8')).toBe('#111111');
  });

  it('keeps white for mid-tone backgrounds that still clear 3:1', () => {
    expect(badgeTextColor('#cc6699')).toBe('#ffffff');
    expect(badgeTextColor('#2496ed')).toBe('#ffffff');
  });

  it('defaults to white for unparseable colors', () => {
    expect(badgeTextColor('rebeccapurple')).toBe('#ffffff');
  });
});
