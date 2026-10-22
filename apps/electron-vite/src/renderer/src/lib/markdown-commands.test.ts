import { EditorState, type Transaction } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vite-plus/test';

import {
  blockquote,
  bold,
  bulletList,
  codeBlock,
  insertImage,
  insertLink,
  italic,
  orderedList,
  strikethrough,
  wrapSelection,
} from './markdown-commands';

/** The exact dispatch spec `wrapSelection` sends to the view. */
interface DispatchSpec {
  changes: { from: number; to: number; insert: string };
  selection: { anchor: number; head: number };
}

interface Exposed {
  dispatches: DispatchSpec[];
  transactions: Transaction[];
  focusCalls: number;
}

/** Minimal EditorView mock: real EditorState + captured transactions. */
function makeView(doc: string, selection?: { from: number; to: number }) {
  const state = EditorState.create({
    doc,
    selection: selection
      ? { anchor: selection.from, head: selection.to }
      : undefined,
  });

  const exposed: Exposed = {
    dispatches: [],
    transactions: [],
    focusCalls: 0,
  };

  const view = {
    state,
    dispatch: (spec: DispatchSpec) => {
      exposed.dispatches.push(spec);
      // Replaying the spec through EditorState.update yields a real
      // Transaction whose `newDoc` / `state.selection.main` we assert on.
      exposed.transactions.push(state.update(spec));
    },
    focus: () => {
      exposed.focusCalls += 1;
    },
  } as unknown as EditorView;

  return { view, exposed };
}

const last = (exposed: Exposed): Transaction =>
  exposed.transactions[exposed.transactions.length - 1];

describe('wrapSelection', () => {
  it('wraps the selected text and places the cursor after the closing delimiter', () => {
    const { view, exposed } = makeView('hello world', { from: 0, to: 11 });
    expect(wrapSelection(view, '**', '**', 'bold text')).toBe(true);

    const tr = last(exposed);
    expect(tr.newDoc.toString()).toBe('**hello world**');
    // anchor = from + insert.length (after the closing `**`)
    expect(tr.state.selection.main.anchor).toBe(15);
    expect(tr.state.selection.main.head).toBe(15);
    expect(exposed.focusCalls).toBe(1);
  });

  it('inserts the placeholder and keeps the cursor inside the delimiters when nothing is selected', () => {
    const { view, exposed } = makeView('');
    expect(bold(view)).toBe(true);

    const tr = last(exposed);
    expect(tr.newDoc.toString()).toBe('**bold text**');
    // anchor = from + before.length (after the opening `**`)
    expect(tr.state.selection.main.anchor).toBe(2);
  });

  it('wraps a multi-line selection as one unit', () => {
    const { view, exposed } = makeView('alpha\nbeta', { from: 0, to: 10 });
    expect(bold(view)).toBe(true);
    expect(last(exposed).newDoc.toString()).toBe('**alpha\nbeta**');
  });
});

interface CommandCase {
  name: string;
  run: (view: EditorView) => boolean;
  wrap: (text: string) => string;
}

/** Toolbar definitions for each named command (selection 0..5 → "hello"). */
const COMMANDS: CommandCase[] = [
  { name: 'bold', run: bold, wrap: (t) => `**${t}**` },
  { name: 'italic', run: italic, wrap: (t) => `*${t}*` },
  { name: 'strikethrough', run: strikethrough, wrap: (t) => `~~${t}~~` },
  { name: 'bullet list', run: bulletList, wrap: (t) => `- ${t}` },
  { name: 'ordered list', run: orderedList, wrap: (t) => `1. ${t}` },
  { name: 'code block', run: codeBlock, wrap: (t) => '```\n' + t + '\n```' },
  { name: 'blockquote', run: blockquote, wrap: (t) => `> ${t}` },
  { name: 'insert link', run: insertLink, wrap: (t) => `[${t}](url)` },
  { name: 'insert image', run: insertImage, wrap: (t) => `![${t}](url)` },
];

for (const command of COMMANDS) {
  it(`${command.name} wraps a selection with its exact toolbar definition`, () => {
    const { view, exposed } = makeView('hello', { from: 0, to: 5 });
    expect(command.run(view)).toBe(true);
    expect(last(exposed).newDoc.toString()).toBe(command.wrap('hello'));
  });
}
