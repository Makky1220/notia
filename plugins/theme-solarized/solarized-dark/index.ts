import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const solarizedDark: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#002b36',
  '--app-base': '#00212b',
  '--app-bg': '#002b36',
  '--app-surface': '#073642',
  '--app-surface-hover': '#0b3a47',
  '--app-hover': '#073642',
  '--app-hover-strong': '#0d3f4b',
  '--app-selection': '#0f4757',
  '--app-border': '#073642',
  '--app-border-strong': '#586e75',
  '--app-sidebar': '#00212b',

  '--app-text-primary': '#93a1a1',
  '--app-text-secondary': '#839496',
  '--app-text-muted': '#586e75',

  '--app-accent': '#268bd2',
  '--app-accent-hover': '#2aa198',
  '--app-accent-active': '#1874b8',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#859900',
  '--app-success-bg': '#647400',
  '--app-success-bg-hover': '#556500',
  '--app-danger': '#dc322f',
  '--app-warning': '#b58900',
  '--app-info': '#268bd2',

  '--app-editor-bg': '#002b36',
  '--app-editor-active-line': '#073642',
  '--app-editor-selection': '#09424f',
  '--app-editor-cursor': '#839496',

  '--app-diff-add-bg': 'rgba(133, 153, 0, 0.2)',
  '--app-diff-del-bg': 'rgba(220, 50, 47, 0.2)',

  '--app-syntax-comment': '#586e75',
  '--app-syntax-keyword': '#859900',
  '--app-syntax-string': '#2aa198',
  '--app-syntax-number': '#d33682',
  '--app-syntax-function': '#268bd2',
  '--app-syntax-variable': '#b58900',
  '--app-syntax-operator': '#657b83',
  '--app-syntax-heading': '#268bd2',
  '--app-syntax-type': '#b58900',
  '--app-syntax-attribute': '#b58900',
  '--app-syntax-property': '#268bd2',
  '--app-syntax-tag': '#268bd2',
  '--app-syntax-punct': '#657b83',
  '--app-syntax-link': '#268bd2',
  '--app-syntax-inline-code-bg': '#073642',
  '--app-syntax-inline-code-fg': '#dc322f',
  '--app-syntax-code-block-bg': '#073642',
});
