import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const kanagawaLotus: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#f2ecbc',
  '--app-base': '#e9dfc0',
  '--app-bg': '#f2ecbc',
  '--app-surface': '#fdf6e3',
  '--app-surface-hover': '#f1e8d8',
  '--app-hover': '#f5eed3',
  '--app-hover-strong': '#e6dcc3',
  '--app-selection': '#e5d9b8',
  '--app-border': '#c8c093',
  '--app-border-strong': '#a6a08f',
  '--app-sidebar': '#efe4c3',

  '--app-text-primary': '#545464',
  '--app-text-secondary': '#6c6c74',
  '--app-text-muted': '#8a8a7f',

  '--app-accent': '#2d4f67',
  '--app-accent-hover': '#3b5e7a',
  '--app-accent-active': '#1c3b4c',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#6f894e',
  '--app-success-bg': '#6f894e',
  '--app-success-bg-hover': '#5c7a40',
  '--app-danger': '#c84053',
  '--app-warning': '#9f8f53',
  '--app-info': '#2d4f67',

  '--app-editor-bg': '#f2ecbc',
  '--app-editor-active-line': '#efe6c9',
  '--app-editor-selection': 'rgba(45, 79, 103, 0.15)',
  '--app-editor-cursor': '#2d4f67',

  '--app-diff-add-bg': 'rgba(111, 137, 78, 0.18)',
  '--app-diff-del-bg': 'rgba(200, 64, 83, 0.15)',

  '--app-syntax-comment': '#8a8a7f',
  '--app-syntax-keyword': '#c84053',
  '--app-syntax-string': '#6f894e',
  '--app-syntax-number': '#b1611f',
  '--app-syntax-function': '#2d4f67',
  '--app-syntax-variable': '#c84053',
  '--app-syntax-operator': '#5d5d70',
  '--app-syntax-heading': '#9f8f53',
  '--app-syntax-type': '#6c6c74',
  '--app-syntax-attribute': '#b1611f',
  '--app-syntax-property': '#9f8f53',
  '--app-syntax-tag': '#6f894e',
  '--app-syntax-punct': '#5d5d70',
  '--app-syntax-link': '#2d4f67',
  '--app-syntax-inline-code-bg': '#e5ddd0',
  '--app-syntax-inline-code-fg': '#c84053',
  '--app-syntax-code-block-bg': '#eae0c5',
});
