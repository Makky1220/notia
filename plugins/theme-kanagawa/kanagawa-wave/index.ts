import {
  toThemePlugin,
  type ThemePlugin,
} from '../../../src/renderer/src/plugins/types';
import pkg from './package.json';

export const kanagawaWave: ThemePlugin = toThemePlugin(pkg, {
  '--app-window': '#1f1f28',
  '--app-base': '#16161d',
  '--app-bg': '#1f1f28',
  '--app-surface': '#18181f',
  '--app-surface-hover': '#262637',
  '--app-hover': '#262637',
  '--app-hover-strong': '#363646',
  '--app-selection': '#223249',
  '--app-border': '#363646',
  '--app-border-strong': '#43444e',
  '--app-sidebar': '#16161d',

  '--app-text-primary': '#dcd7ba',
  '--app-text-secondary': '#c8c093',
  '--app-text-muted': '#727169',

  '--app-accent': '#7e9cd8',
  '--app-accent-hover': '#9cabca',
  '--app-accent-active': '#6582c5',
  '--app-accent-fg': '#ffffff',

  '--app-success': '#76946a',
  '--app-success-bg': '#5a7355',
  '--app-success-bg-hover': '#4a6150',
  '--app-danger': '#c34043',
  '--app-warning': '#c0a36e',
  '--app-info': '#7e9cd8',

  '--app-editor-bg': '#1f1f28',
  '--app-editor-active-line': '#16161d',
  '--app-editor-selection': '#283b53',
  '--app-editor-cursor': '#dcd7ba',

  '--app-diff-add-bg': 'rgba(118, 148, 106, 0.2)',
  '--app-diff-del-bg': 'rgba(195, 64, 67, 0.2)',

  '--app-syntax-comment': '#727169',
  '--app-syntax-keyword': '#957fb8',
  '--app-syntax-string': '#98bb6c',
  '--app-syntax-number': '#dca561',
  '--app-syntax-function': '#7e9cd8',
  '--app-syntax-variable': '#c34043',
  '--app-syntax-operator': '#89b482',
  '--app-syntax-heading': '#c0a36e',
  '--app-syntax-type': '#dcd7ba',
  '--app-syntax-attribute': '#dca561',
  '--app-syntax-property': '#c0a36e',
  '--app-syntax-tag': '#658594',
  '--app-syntax-punct': '#c8c093',
  '--app-syntax-link': '#7e9cd8',
  '--app-syntax-inline-code-bg': '#283048',
  '--app-syntax-inline-code-fg': '#c34043',
  '--app-syntax-code-block-bg': '#16161d',
});
