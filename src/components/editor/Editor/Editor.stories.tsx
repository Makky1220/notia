import type { Meta, StoryObj } from '@storybook/react-vite';
import { completionStatus } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { expect, fn, waitFor, within } from 'storybook/test';
import { userEvent } from 'vitest/browser';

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
