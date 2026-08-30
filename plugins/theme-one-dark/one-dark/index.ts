import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const oneDark: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#282c34',
  '--app-base': '#21252b',
  '--app-bg': '#282c34',
  '--app-surface': '#21252b',
  '--app-surface-hover': '#2c313a',
  '--app-hover': '#2c313a',
  '--app-hover-strong': '#353b45',
  '--app-selection': '#3e4451',
  '--app-border': '#21252b',
  '--app-border-strong': '#3e4451',
  '--app-sidebar': '#21252b',

  '--app-text-primary': '#abb2bf',
  '--app-text-secondary': '#636d83',
  '--app-text-muted': '#5c6370',

  '--app-accent': '#61afef',
  '--app-accent-hover': '#7abcf2',
  '--app-accent-active': '#4f9fe0',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#98c379',
  '--app-success-bg': '#98c379',
  '--app-success-bg-hover': '#83ad69',
  '--app-danger': '#e06c75',
  '--app-warning': '#e5c07b',
  '--app-info': '#61afef',

  '--app-editor-bg': '#282c34',
  '--app-editor-active-line': '#2c313a',
  '--app-editor-selection': '#3e4451',
  '--app-editor-cursor': '#528bff',

  '--app-diff-add-bg': 'rgba(152, 193, 121, 0.15)',
  '--app-diff-del-bg': 'rgba(224, 108, 117, 0.15)',

  '--app-syntax-comment': '#7f848e',
  '--app-syntax-keyword': '#c678dd',
  '--app-syntax-string': '#98c379',
  '--app-syntax-number': '#d19a66',
  '--app-syntax-function': '#61afef',
  '--app-syntax-variable': '#e06c75',
  '--app-syntax-operator': '#56b6c2',
  '--app-syntax-heading': '#e06c75',
  '--app-syntax-type': '#e5c07b',
  '--app-syntax-attribute': '#d19a66',
  '--app-syntax-property': '#e06c75',
  '--app-syntax-tag': '#e06c75',
  '--app-syntax-punct': '#abb2bf',
  '--app-syntax-link': '#61afef',
  '--app-syntax-inline-code-bg': '#2c313a',
  '--app-syntax-inline-code-fg': '#e06c75',
  '--app-syntax-code-block-bg': '#21252b',
});
