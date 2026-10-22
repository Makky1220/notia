import { HighlightStyle } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

export const codeEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--app-editor-bg)',
    color: 'var(--app-text-primary)',
  },
  '.cm-content': {
    caretColor: 'var(--app-editor-cursor)',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: 'var(--app-editor-cursor)',
  },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    {
      backgroundColor: 'var(--app-editor-selection)',
    },
  '.cm-activeLine': {
    backgroundColor: 'var(--app-editor-active-line)',
  },
  '.cm-gutters': {
    // 背景を持たせない。持たせると .cm-editor の背景（同じ --app-editor-bg）と
    // 二重に合成され、透過時に本文より不透明な帯に見える。透明にして
    // .cm-editor の 1 層だけを見せる（不透明時は同色なので見た目は変わらない）。
    backgroundColor: 'transparent',
    color: 'var(--app-text-muted)',
    border: 'none',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--app-editor-active-line)',
    color: 'var(--app-text-primary)',
  },
  '.cm-matchingBracket': {
    backgroundColor: 'var(--app-editor-selection)',
    outline: '1px solid var(--app-border-strong)',
  },
  '.cm-scroller': {
    flex: '1 1 0',
    minHeight: '0',
    overflow: 'auto',
    fontFamily: 'var(--app-font-editor)',
    fontSize: 'var(--app-editor-font-size)',
    lineHeight: '1.6',
    scrollbarWidth: 'thin',
    scrollbarColor: 'transparent transparent',
    transition: 'scrollbar-color 300ms ease',
    '&.scrolling': {
      scrollbarColor: 'var(--app-text-secondary) transparent',
    },
  },
  '.cm-tooltip.cm-tooltip-autocomplete': {
    border: '1px solid var(--app-border)',
    borderRadius: '8px',
    backgroundColor: 'var(--app-surface)',
    color: 'var(--app-text-primary)',
    overflow: 'hidden',
    boxShadow: 'var(--app-shadow-lg)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {
    fontFamily: 'var(--app-font-ui)',
    maxHeight: '16em',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
    padding: '3px 8px',
    lineHeight: '1.5',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--app-surface-hover)',
    color: 'var(--app-text-primary)',
  },
  '.cm-completionLabel': {
    color: 'var(--app-text-primary)',
  },
});

export const editorHighlightStyle = HighlightStyle.define([
  {
    tag: tags.heading1,
    color: 'var(--app-syntax-heading)',
    fontSize: '2em',
    fontWeight: '600',
  },
  {
    tag: tags.heading2,
    color: 'var(--app-syntax-heading)',
    fontSize: '1.5em',
    fontWeight: '600',
  },
  {
    tag: tags.heading3,
    color: 'var(--app-syntax-heading)',
    fontSize: '1.25em',
    fontWeight: '600',
  },
  {
    tag: tags.heading4,
    color: 'var(--app-syntax-heading)',
    fontSize: '1em',
    fontWeight: '600',
  },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  {
    tag: tags.comment,
    color: 'var(--app-syntax-comment)',
    fontStyle: 'italic',
  },
  { tag: tags.keyword, color: 'var(--app-syntax-keyword)' },
  { tag: tags.string, color: 'var(--app-syntax-string)' },
  {
    tag: [tags.number, tags.integer, tags.float],
    color: 'var(--app-syntax-number)',
  },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: 'var(--app-syntax-function)',
  },
  {
    tag: [tags.variableName, tags.definition(tags.variableName)],
    color: 'var(--app-syntax-variable)',
  },
  {
    tag: [
      tags.operator,
      tags.logicOperator,
      tags.arithmeticOperator,
      tags.compareOperator,
      tags.updateOperator,
    ],
    color: 'var(--app-syntax-operator)',
  },
  { tag: tags.heading, color: 'var(--app-syntax-heading)' },
  { tag: [tags.typeName, tags.className], color: 'var(--app-syntax-type)' },
  { tag: tags.attributeName, color: 'var(--app-syntax-attribute)' },
  { tag: tags.propertyName, color: 'var(--app-syntax-property)' },
  { tag: tags.tagName, color: 'var(--app-syntax-tag)' },
  { tag: tags.bool, color: 'var(--app-syntax-keyword)' },
  { tag: tags.punctuation, color: 'var(--app-syntax-punct)' },
  { tag: [tags.link, tags.url], color: 'var(--app-syntax-link)' },
  { tag: tags.invalid, color: 'var(--app-danger)' },
]);
