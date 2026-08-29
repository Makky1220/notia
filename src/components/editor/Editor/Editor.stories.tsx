import type { Meta, StoryObj } from '@storybook/react-vite';
import { completionStatus } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { expect, fn, waitFor, within, userEvent } from 'storybook/test';

import {
  MARKDOWN_KEYS,
  prefixSelection,
  shortcutLabel,
  wrapSelection,
} from '@/lib/markdown-format';
import { Editor } from './Editor';

const meta = {
  title: 'Components/editor/Editor',
  component: Editor,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen bg-app-bg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Editor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    initialDoc:
      '# Hello Editor\n\nThis is a **CodeMirror** markdown editor.\n\n- item one\n- item two\n',
    onChange: fn(),
    onViewReady: fn(),
  },
};

export const EmptyDocument: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
  },
};

export const EmojiCompletion: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const content = canvas.getByRole('textbox');

    await userEvent.click(content);
    await userEvent.type(content, ':thu');

    await waitFor(() => {
      expect(
        canvasElement.querySelector('.cm-tooltip-autocomplete'),
      ).not.toBeNull();
    });
    await waitFor(() => {
      expect(
        canvasElement.querySelector('.cm-tooltip-autocomplete')?.textContent,
      ).toContain('thumbsup');
    });

    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    expect({ status: completionStatus(view.state) }).toEqual({
      status: 'active',
    });

    // acceptCompletion rejects Enter within interactionDelay (default 75ms)
    // of the last tooltip update, so wait it out before confirming.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await userEvent.keyboard('{Enter}');

    await waitFor(() => {
      expect(canvasElement.textContent).toContain(':thumbsup:');
    });
    expect(args.onChange).toHaveBeenCalled();
  },
};

export const EmojiCompletionNoMatch: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
  },
  play: async ({ canvasElement }) => {
    const content = within(canvasElement).getByRole('textbox');

    await userEvent.click(content);
    await userEvent.type(content, ':qqq');

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(canvasElement.querySelector('.cm-tooltip-autocomplete')).toBeNull();
  },
};

const makeView = (doc: string) =>
  new EditorView({ state: EditorState.create({ doc }) });

export const FormatHelpers: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
  },
  play: async () => {
    const emptyView = makeView('');
    emptyView.dispatch({ selection: { anchor: 0 } });
    wrapSelection(emptyView, '**', '**', 'bold text');
    expect(emptyView.state.doc.toString()).toBe('**bold text**');
    expect(emptyView.state.selection.main.anchor).toBe(2);

    const selectView = makeView('hello');
    selectView.dispatch({ selection: { anchor: 0, head: 5 } });
    wrapSelection(selectView, '**', '**');
    expect(selectView.state.doc.toString()).toBe('**hello**');

    const listView = makeView('a\n\nb');
    listView.dispatch({ selection: { anchor: 0, head: 4 } });
    prefixSelection(listView, '- ');
    expect(listView.state.doc.toString()).toBe('- a\n\n- b');

    const quoteView = makeView('');
    quoteView.dispatch({ selection: { anchor: 0 } });
    prefixSelection(quoteView, '> ', 'quote');
    expect(quoteView.state.doc.toString()).toBe('> quote');

    const label = shortcutLabel(MARKDOWN_KEYS.bold);
    expect(['⌘B', 'Ctrl+B']).toContain(label);

    emptyView.destroy();
    selectView.destroy();
    listView.destroy();
    quoteView.destroy();
  },
};

const sendMod = async (key: string) => {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const start = isMac ? '{Meta>}' : '{Control>}';
  const end = isMac ? '{/Meta}' : '{/Control}';
  await userEvent.keyboard(`${start}${key}${end}`);
};

export const FormattingShortcuts: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const content = within(canvasElement).getByRole('textbox');

    await userEvent.click(content);
    await userEvent.type(content, 'abc');
    await sendMod('a');
    await sendMod('b');

    await waitFor(() => {
      const calls = (args.onChange as any).mock.calls;
      expect(calls[calls.length - 1][0]).toBe('**abc**');
    });
  },
};

export const FormattingShortcutsVimMode: Story = {
  args: {
    initialDoc: '',
    vimEnabled: true,
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const content = within(canvasElement).getByRole('textbox');

    await userEvent.click(content);
    await userEvent.keyboard('i');
    await userEvent.type(content, 'abc');
    await sendMod('a');
    await sendMod('b');

    await waitFor(() => {
      const calls = (args.onChange as any).mock.calls;
      expect(calls[calls.length - 1][0]).toBe('**abc**');
    });
  },
};
