import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const nord: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#2e3440',
  '--app-base': '#242933',
  '--app-bg': '#2e3440',
  '--app-surface': '#3b4252',
  '--app-surface-hover': '#434c5e',
  '--app-hover': '#3b4252',
  '--app-hover-strong': '#434c5e',
  '--app-selection': '#434c5e',
  '--app-border': '#3b4252',
  '--app-border-strong': '#4c566a',
  '--app-sidebar': '#2e3440',

  '--app-text-primary': '#d8dee9',
  '--app-text-secondary': '#d8dee9',
  '--app-text-muted': '#616e88',

  '--app-accent': '#88c0d0',
  '--app-accent-hover': '#81a1c1',
  '--app-accent-active': '#5e81ac',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#a3be8c',
  '--app-success-bg': '#7d9b6f',
  '--app-success-bg-hover': '#6d8a5f',
  '--app-danger': '#bf616a',
  '--app-warning': '#ebcb8b',
  '--app-info': '#81a1c1',

  '--app-editor-bg': '#2e3440',
  '--app-editor-active-line': '#3b4252',
  '--app-editor-selection': '#434c5e',
  '--app-editor-cursor': '#88c0d0',

  '--app-diff-add-bg': 'rgba(163, 190, 140, 0.2)',
  '--app-diff-del-bg': 'rgba(191, 97, 106, 0.2)',

  '--app-syntax-comment': '#616e88',
  '--app-syntax-keyword': '#81a1c1',
  '--app-syntax-string': '#a3be8c',
  '--app-syntax-number': '#d08770',
  '--app-syntax-function': '#88c0d0',
  '--app-syntax-variable': '#ebcb8b',
  '--app-syntax-operator': '#8fbcbb',
  '--app-syntax-heading': '#8fbcbb',
  '--app-syntax-type': '#d8dee9',
  '--app-syntax-attribute': '#d08770',
  '--app-syntax-property': '#8fbcbb',
  '--app-syntax-tag': '#81a1c1',
  '--app-syntax-punct': '#d8dee9',
  '--app-syntax-link': '#88c0d0',
  '--app-syntax-inline-code-bg': '#3b4252',
  '--app-syntax-inline-code-fg': '#bf616a',
  '--app-syntax-code-block-bg': '#3b4252',
});
