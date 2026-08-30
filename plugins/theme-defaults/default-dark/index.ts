import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const defaultDark: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#1e1e22',
  '--app-base': '#17171a',
  '--app-bg': '#1e1e22',
  '--app-surface': '#232327',
  '--app-surface-hover': '#2a2a30',
  '--app-hover': '#26262b',
  '--app-hover-strong': '#323238',
  '--app-selection': '#2f3d52',
  '--app-border': '#2a2a30',
  '--app-border-strong': '#3a3a42',
  '--app-sidebar': '#17171a',

  '--app-text-primary': '#d4d4d8',
  '--app-text-secondary': '#9ca3af',
  '--app-text-muted': '#6b7280',

  '--app-accent': '#4a9eff',
  '--app-accent-hover': '#6bb0ff',
  '--app-accent-active': '#3b8ae6',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#4ade80',
  '--app-success-bg': '#3fb950',
  '--app-success-bg-hover': '#35a044',
  '--app-danger': '#f87171',
  '--app-warning': '#fbbf24',
  '--app-info': '#58a6ff',

  '--app-editor-bg': '#1e1e22',
  '--app-editor-active-line': '#26262b',
  '--app-editor-selection': '#2f3d52',
  '--app-editor-cursor': '#4a9eff',

  '--app-diff-add-bg': 'rgba(74, 222, 128, 0.15)',
  '--app-diff-del-bg': 'rgba(248, 113, 113, 0.15)',

  '--app-syntax-comment': '#7a7a85',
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
  '--app-syntax-punct': '#a8a8b3',
  '--app-syntax-link': '#61afef',
  '--app-syntax-inline-code-bg': '#2a2a30',
  '--app-syntax-inline-code-fg': '#e06c75',
  '--app-syntax-code-block-bg': '#17171a',
});
