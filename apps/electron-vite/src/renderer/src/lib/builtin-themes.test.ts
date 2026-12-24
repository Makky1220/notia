import { describe, expect, it } from 'vite-plus/test';

import {
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  getBuiltinTheme,
  isBuiltinTheme,
  resolveEffectiveThemeId,
} from './builtin-themes';

describe('isBuiltinTheme', () => {
  it('ビルトインテーマIDなら true を返す', () => {
    expect(isBuiltinTheme('default-dark')).toBe(true);
    expect(isBuiltinTheme('nord-light')).toBe(true);
    expect(isBuiltinTheme('kanagawa-wave')).toBe(true);
  });

  it('未知のIDなら false を返す', () => {
    expect(isBuiltinTheme('unknown-theme')).toBe(false);
    expect(isBuiltinTheme('')).toBe(false);
  });
});

describe('getBuiltinTheme', () => {
  it('IDに対応するビルトインテーマを返す', () => {
    const theme = getBuiltinTheme('nord');
    expect(theme?.id).toBe('nord');
    expect(theme?.name).toBe('Nord');
    expect(theme?.appearance).toBe('dark');
  });

  it('未知のIDなら undefined を返す', () => {
    expect(getBuiltinTheme('unknown-theme')).toBeUndefined();
  });
});

describe('resolveEffectiveThemeId', () => {
  it('default-dark / default-light は OSテーマに解決する', () => {
    expect(resolveEffectiveThemeId('default-dark', 'default-dark')).toBe(
      'default-dark',
    );
    expect(resolveEffectiveThemeId('default-dark', 'default-light')).toBe(
      'default-light',
    );
    expect(resolveEffectiveThemeId('default-light', 'default-dark')).toBe(
      'default-dark',
    );
    expect(resolveEffectiveThemeId('default-light', 'default-light')).toBe(
      'default-light',
    );
  });

  it('非デフォルトテーマはそのまま返す', () => {
    expect(resolveEffectiveThemeId('nord', 'default-dark')).toBe('nord');
    expect(resolveEffectiveThemeId('one-light', 'default-light')).toBe(
      'one-light',
    );
  });

  it('DEFAULT_DARK_THEME_ID / DEFAULT_LIGHT_THEME_ID 定数と一致する', () => {
    expect(
      resolveEffectiveThemeId(DEFAULT_DARK_THEME_ID, 'default-light'),
    ).toBe('default-light');
    expect(
      resolveEffectiveThemeId(DEFAULT_LIGHT_THEME_ID, 'default-dark'),
    ).toBe('default-dark');
  });
});
