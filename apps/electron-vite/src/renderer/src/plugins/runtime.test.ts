import { describe, expect, it } from 'vite-plus/test';

import { themeToTranslucentCss } from './runtime';
import type { ThemePlugin } from './types';

function makeTheme(
  id: string,
  appearance: 'dark' | 'light',
  variables: Record<string, string>,
): ThemePlugin {
  return {
    manifest: {
      id,
      name: id,
      packageName: `theme-${id}`,
      version: '0.0.0',
      description: '',
      author: 'test',
      type: 'theme',
      builtin: true,
      appearance,
      preview: { bg: '#000', surface: '#111', text: '#fff', accent: '#0af' },
    },
    variables,
  };
}

const darkTheme = makeTheme('default-dark', 'dark', {
  '--app-window': '#1e1e1e',
  '--app-editor-bg': '#1e1e1e',
  '--app-text-primary': '#f5f5f7',
});

describe('themeToTranslucentCss', () => {
  it('gates the overrides behind the data-transparent attribute', () => {
    const css = themeToTranslucentCss(darkTheme);
    expect(css).toContain(
      "[data-theme='default-dark'][data-transparent='true']",
    );
  });

  it('mixes present surface tokens toward transparent', () => {
    const css = themeToTranslucentCss(darkTheme);
    expect(css).toContain(
      '--app-window: color-mix(in srgb, #1e1e1e 55%, transparent);',
    );
    expect(css).toContain(
      '--app-editor-bg: color-mix(in srgb, #1e1e1e 72%, transparent);',
    );
  });

  it('leaves foreground tokens untouched', () => {
    const css = themeToTranslucentCss(darkTheme);
    expect(css).not.toContain('--app-text-primary');
  });

  it('uses a higher opacity for light themes', () => {
    const light = makeTheme('default-light', 'light', {
      '--app-window': '#ffffff',
    });
    const css = themeToTranslucentCss(light);
    expect(css).toContain(
      '--app-window: color-mix(in srgb, #ffffff 68%, transparent);',
    );
  });

  it('returns an empty string when no surface tokens are defined', () => {
    const bare = makeTheme('bare', 'dark', { '--app-text-primary': '#fff' });
    expect(themeToTranslucentCss(bare)).toBe('');
  });
});
