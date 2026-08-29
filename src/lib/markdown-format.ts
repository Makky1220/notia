import { Prec, type Extension } from '@codemirror/state';
import { type EditorView, keymap } from '@codemirror/view';

export const MARKDOWN_KEYS = {
  bold: 'Mod-b',
  italic: 'Mod-i',
  strikethrough: 'Mod-Shift-s',
  bulletList: 'Mod-Shift-8',
  orderedList: 'Mod-Shift-7',
  link: 'Mod-k',
  image: 'Mod-Shift-i',
  codeBlock: 'Mod-Shift-c',
  blockquote: 'Mod-Shift-q',
} as const;

export const isMac = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform);

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Escape: 'Esc',
  Tab: 'Tab',
  Enter: 'Enter',
  Backspace: 'Backspace',
  Home: 'Home',
  End: 'End',
  Comma: ',',
};

export function shortcutLabel(keys: string): string {
  const mac = isMac();
  return keys
    .split('-')
    .map((part) => {
      switch (part) {
        case 'Mod':
          return mac ? '⌘' : 'Ctrl+';
        case 'Shift':
          return mac ? '⇧' : 'Shift+';
        case 'Alt':
          return mac ? '⌥' : 'Alt+';
        case 'Ctrl':
          return 'Ctrl+';
        default: {
          const name = KEY_NAMES[part];
          if (name) return name;
          return part.length === 1
            ? part.toUpperCase()
            : part.charAt(0).toUpperCase() + part.slice(1);
        }
      }
    })
    .join('');
}

export function wrapSelection(
  view: EditorView,
  before: string,
  after: string,
  placeholder?: string,
) {
  const { from, to } = view.state.selection.main;
  const selectedText = view.state.sliceDoc(from, to);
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
}

export function prefixSelection(
  view: EditorView,
  marker: string,
  placeholder?: string,
) {
  const { from, to } = view.state.selection.main;

  if (from === to) {
    const insert = marker + (placeholder ?? '');
    view.dispatch({
      changes: { from, insert },
      selection: {
        anchor: from + insert.length,
        head: from + insert.length,
      },
    });
    view.focus();
    return;
  }

  const text = view.state.sliceDoc(from, to);
  const insert = text
    .split('\n')
    .map((line) => (line.trim() === '' ? line : marker + line))
    .join('\n');

  view.dispatch({
    changes: { from, to, insert },
    selection: {
      anchor: from,
      head: from + insert.length,
    },
  });

  view.focus();
}

export const markdownKeymap = [
  {
    key: MARKDOWN_KEYS.bold,
    run: (view: EditorView) => {
      wrapSelection(view, '**', '**', 'bold text');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.italic,
    run: (view: EditorView) => {
      wrapSelection(view, '*', '*', 'italic text');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.strikethrough,
    run: (view: EditorView) => {
      wrapSelection(view, '~~', '~~', 'strikethrough');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.bulletList,
    run: (view: EditorView) => {
      prefixSelection(view, '- ', 'list item');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.orderedList,
    run: (view: EditorView) => {
      prefixSelection(view, '1. ', 'list item');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.link,
    run: (view: EditorView) => {
      wrapSelection(view, '[', '](url)', 'link text');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.image,
    run: (view: EditorView) => {
      wrapSelection(view, '![', '](url)', 'alt text');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.codeBlock,
    run: (view: EditorView) => {
      wrapSelection(view, '```\n', '\n```', 'code');
      return true;
    },
  },
  {
    key: MARKDOWN_KEYS.blockquote,
    run: (view: EditorView) => {
      prefixSelection(view, '> ', 'quote');
      return true;
    },
  },
] as const;

export const markdownKeymapExtension: Extension = Prec.high(
  keymap.of([...markdownKeymap]),
);
