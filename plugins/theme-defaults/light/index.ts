import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const light: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#ffffff',
  '--app-base': '#f4f6f8',
  '--app-bg': '#ffffff',
  '--app-surface': '#eef1f4',
  '--app-surface-hover': '#e2e8f0',
  '--app-hover': '#eef2f7',
  '--app-hover-strong': '#e2e8f0',
  '--app-selection': '#dbeafe',
  '--app-border': '#e2e8f0',
  '--app-border-strong': '#cbd5e1',
  '--app-sidebar': '#f8fafc',

  '--app-text-primary': '#1e293b',
  '--app-text-secondary': '#475569',
  '--app-text-muted': '#94a3b8',

  '--app-accent': '#0ea5e9',
  '--app-accent-hover': '#0284c7',
  '--app-accent-active': '#0369a1',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#16a34a',
  '--app-success-bg': '#16a34a',
  '--app-success-bg-hover': '#15803d',
  '--app-danger': '#dc2626',
  '--app-warning': '#d97706',
  '--app-info': '#2563eb',

  '--app-editor-bg': '#ffffff',
  '--app-editor-active-line': '#f1f5f9',
  '--app-editor-selection': 'rgba(59, 130, 246, 0.2)',
  '--app-editor-cursor': '#0284c7',

  '--app-diff-add-bg': 'rgba(22, 163, 74, 0.12)',
  '--app-diff-del-bg': 'rgba(220, 38, 38, 0.12)',

  '--app-syntax-comment': '#6e7781',
  '--app-syntax-keyword': '#cf222e',
  '--app-syntax-string': '#0a3069',
  '--app-syntax-number': '#0550ae',
  '--app-syntax-function': '#8250df',
  '--app-syntax-variable': '#953800',
  '--app-syntax-operator': '#0550ae',
  '--app-syntax-heading': '#0550ae',
  '--app-syntax-type': '#953800',
  '--app-syntax-attribute': '#953800',
  '--app-syntax-property': '#116329',
  '--app-syntax-tag': '#116329',
  '--app-syntax-punct': '#1f2328',
  '--app-syntax-link': '#0969da',
  '--app-syntax-inline-code-bg': '#eff1f3',
  '--app-syntax-inline-code-fg': '#cf222e',
  '--app-syntax-code-block-bg': '#f6f8fa',
});
