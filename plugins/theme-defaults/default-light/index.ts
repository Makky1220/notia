import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const defaultLight: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#ffffff',
  '--app-base': '#f5f6f8',
  '--app-bg': '#ffffff',
  '--app-surface': '#f0f2f5',
  '--app-surface-hover': '#e4e7ec',
  '--app-hover': '#eceff3',
  '--app-hover-strong': '#e0e4ea',
  '--app-selection': '#dbeafe',
  '--app-border': '#e4e7ec',
  '--app-border-strong': '#cbd2dc',
  '--app-sidebar': '#f8f9fb',

  '--app-text-primary': '#24292f',
  '--app-text-secondary': '#57606a',
  '--app-text-muted': '#8c959f',

  '--app-accent': '#0969da',
  '--app-accent-hover': '#0757ba',
  '--app-accent-active': '#05489b',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#1a7f37',
  '--app-success-bg': '#1a7f37',
  '--app-success-bg-hover': '#116329',
  '--app-danger': '#cf222e',
  '--app-warning': '#bf8700',
  '--app-info': '#0969da',

  '--app-editor-bg': '#ffffff',
  '--app-editor-active-line': '#f5f6f8',
  '--app-editor-selection': 'rgba(9, 105, 218, 0.18)',
  '--app-editor-cursor': '#0969da',

  '--app-diff-add-bg': 'rgba(26, 127, 55, 0.12)',
  '--app-diff-del-bg': 'rgba(207, 34, 46, 0.12)',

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
