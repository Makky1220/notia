import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { applyTheme, getThemeAppearance } from './runtime';

const dataset: Record<string, string> = {};

beforeEach(() => {
  dataset.theme = '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).document = {
    documentElement: { dataset },
  };
});

afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).document;
});

describe('applyTheme', () => {
  it('ビルトインテーマID（dark）を適用する', () => {
    applyTheme('default-dark');
    expect(dataset.theme).toBe('default-dark');
  });

  it('ビルトインテーマID（light）を適用する', () => {
    applyTheme('default-light');
    expect(dataset.theme).toBe('default-light');
  });

  it('他のビルトインテーマIDを適用する', () => {
    applyTheme('nord');
    expect(dataset.theme).toBe('nord');
  });

  it('未知のIDはデフォルトテーマ（default-dark）にフォールバックする', () => {
    applyTheme('unknown-theme');
    expect(dataset.theme).toBe('default-dark');
  });

  it('空文字列はデフォルトテーマにフォールバックする', () => {
    applyTheme('');
    expect(dataset.theme).toBe('default-dark');
  });
});

describe('getThemeAppearance', () => {
  it('ビルトインダークテーマは "dark" を返す', () => {
    expect(getThemeAppearance('default-dark')).toBe('dark');
    expect(getThemeAppearance('one-dark')).toBe('dark');
    expect(getThemeAppearance('nord')).toBe('dark');
  });

  it('ビルトインライトテーマは "light" を返す', () => {
    expect(getThemeAppearance('default-light')).toBe('light');
    expect(getThemeAppearance('one-light')).toBe('light');
    expect(getThemeAppearance('nord-light')).toBe('light');
  });

  it('未知のIDは "dark" を返す', () => {
    expect(getThemeAppearance('unknown-theme')).toBe('dark');
  });
});
