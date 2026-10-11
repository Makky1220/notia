import { toThemePlugin, type ThemePlugin } from '../../types';
import pkg from './package.json';

export const defaultLight: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#ffffff',
  '--app-base': '#f5f5f7',
  '--app-bg': '#ffffff',
  '--app-surface': '#f5f5f7',
  '--app-surface-hover': '#e8e8ed',
  '--app-hover': '#ececf0',
  '--app-hover-strong': '#e0e0e5',
  '--app-selection': 'rgba(0, 122, 255, 0.18)',
  '--app-border': '#e5e5ea',
  '--app-border-strong': '#d1d1d6',
  '--app-sidebar': '#f5f5f7',

  '--app-text-primary': '#1d1d1f',
  '--app-text-secondary': '#6e6e73',
  '--app-text-muted': '#8e8e93',

  '--app-accent': '#007aff',
  '--app-accent-hover': '#3395ff',
  '--app-accent-active': '#0066d6',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#34c759',
  '--app-success-bg': '#2fb350',
  '--app-success-bg-hover': '#249c43',
  '--app-danger': '#ff3b30',
  '--app-warning': '#ff9500',
  '--app-info': '#007aff',

  '--app-editor-bg': '#ffffff',
  '--app-editor-active-line': '#f5f5f7',
  '--app-editor-selection': 'rgba(0, 122, 255, 0.20)',
  '--app-editor-cursor': '#007aff',

  '--app-diff-add-bg': 'rgba(52, 199, 89, 0.14)',
  '--app-diff-del-bg': 'rgba(255, 59, 48, 0.12)',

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
  '--app-syntax-link': '#007aff',
  '--app-syntax-inline-code-bg': '#eff1f3',
  '--app-syntax-inline-code-fg': '#cf222e',
  '--app-syntax-code-block-bg': '#f6f8fa',
});
