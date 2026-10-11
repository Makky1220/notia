import { toThemePlugin, type ThemePlugin } from '../../types';
import pkg from './package.json';

export const defaultDark: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#1e1e1e',
  '--app-base': '#252528',
  '--app-bg': '#1e1e1e',
  '--app-surface': '#2a2a2d',
  '--app-surface-hover': '#333338',
  '--app-hover': '#2f2f34',
  '--app-hover-strong': '#3a3a40',
  '--app-selection': 'rgba(10, 132, 255, 0.28)',
  '--app-border': '#3a3a3c',
  '--app-border-strong': '#48484a',
  '--app-sidebar': '#232326',

  '--app-text-primary': '#f5f5f7',
  '--app-text-secondary': '#a1a1a6',
  '--app-text-muted': '#8e8e93',

  '--app-accent': '#0a84ff',
  '--app-accent-hover': '#409cff',
  '--app-accent-active': '#0071e3',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#30d158',
  '--app-success-bg': '#28cd41',
  '--app-success-bg-hover': '#1fae37',
  '--app-danger': '#ff453a',
  '--app-warning': '#ffd60a',
  '--app-info': '#0a84ff',

  '--app-editor-bg': '#1e1e1e',
  '--app-editor-active-line': '#2a2a2d',
  '--app-editor-selection': 'rgba(10, 132, 255, 0.30)',
  '--app-editor-cursor': '#0a84ff',

  '--app-diff-add-bg': 'rgba(48, 209, 88, 0.15)',
  '--app-diff-del-bg': 'rgba(255, 69, 58, 0.15)',

  '--app-syntax-comment': '#8e8e93',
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
  '--app-syntax-inline-code-bg': '#2a2a2d',
  '--app-syntax-inline-code-fg': '#e06c75',
  '--app-syntax-code-block-bg': '#252528',
});
