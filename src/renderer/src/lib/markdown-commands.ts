import { type EditorView } from '@codemirror/view';

export type MarkdownCommand = (view: EditorView) => boolean;

/**
 * Wrap the current selection (or a placeholder) with `before`/`after`
 * markdown delimiters, exactly mirroring the previous toolbar `insertMarkdown`
 * behavior: cursor lands inside the delimiters when nothing was selected,
 * after the wrapped text when a selection existed.
 */
export function wrapSelection(
  view: EditorView,
  before: string,
  after: string,
  placeholder?: string,
): boolean {
  if (!view) return false;
  const { state } = view;
  const { from, to } = state.selection.main;
  const selectedText = state.sliceDoc(from, to);
  const text = selectedText || placeholder || '';
  const insert = before + text + after;
  view.dispatch({
    changes: { from, to, insert },
    selection: {
      anchor: selectedText ? from + insert.length : from + before.length,
      head: selectedText ? from + insert.length : from + before.length,
    },
  });
  view.focus();
  return true;
}

const makeCommand =
  (before: string, after: string, placeholder?: string): MarkdownCommand =>
  (view) =>
    wrapSelection(view, before, after, placeholder);

export const bold = makeCommand('**', '**', 'bold text');
export const italic = makeCommand('*', '*', 'italic text');
export const strikethrough = makeCommand('~~', '~~', 'strikethrough');
export const bulletList = makeCommand('- ', '', 'list item');
export const orderedList = makeCommand('1. ', '', 'list item');
export const codeBlock = makeCommand('```\n', '\n```', 'code');
export const blockquote = makeCommand('> ', '', 'quote');
export const insertLink = makeCommand('[', '](url)', 'link text');
export const insertImage = makeCommand('![', '](url)', 'alt text');
