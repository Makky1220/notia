import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const kanagawaDragon: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#181616',
  '--app-base': '#0f0d0c',
  '--app-bg': '#181616',
  '--app-surface': '#1f1b18',
  '--app-surface-hover': '#262220',
  '--app-hover': '#262220',
  '--app-hover-strong': '#2b2926',
  '--app-selection': '#2b2825',
  '--app-border': '#2e2c29',
  '--app-border-strong': '#3f3d3a',
  '--app-sidebar': '#0f0d0c',

  '--app-text-primary': '#c5c9c5',
  '--app-text-secondary': '#a6a69c',
  '--app-text-muted': '#6f6b66',

  '--app-accent': '#8a9a7b',
  '--app-accent-hover': '#a0a79b',
  '--app-accent-active': '#6e7b64',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#8a9a7b',
  '--app-success-bg': '#6e7b64',
  '--app-success-bg-hover': '#5c6b54',
  '--app-danger': '#c4746e',
  '--app-warning': '#c4b28a',
  '--app-info': '#8ba4b0',

  '--app-editor-bg': '#181616',
  '--app-editor-active-line': '#1d1a19',
  '--app-editor-selection': '#3a3634',
  '--app-editor-cursor': '#8ba4b0',

  '--app-diff-add-bg': 'rgba(138, 154, 123, 0.2)',
  '--app-diff-del-bg': 'rgba(196, 116, 110, 0.2)',

  '--app-syntax-comment': '#6f6b66',
  '--app-syntax-keyword': '#8992a7',
  '--app-syntax-string': '#8a9a7b',
  '--app-syntax-number': '#b98d7b',
  '--app-syntax-function': '#8ba4b0',
  '--app-syntax-variable': '#c4746e',
  '--app-syntax-operator': '#8ea4a0',
  '--app-syntax-heading': '#c4b28a',
  '--app-syntax-type': '#c5c9c5',
  '--app-syntax-attribute': '#b98d7b',
  '--app-syntax-property': '#c4b28a',
  '--app-syntax-tag': '#8ea4a0',
  '--app-syntax-punct': '#a6a69c',
  '--app-syntax-link': '#8ba4b0',
  '--app-syntax-inline-code-bg': '#242021',
  '--app-syntax-inline-code-fg': '#c4746e',
  '--app-syntax-code-block-bg': '#0f0d0c',
});
