import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import { MarkdownToolbar } from './MarkdownToolbar';

const meta = {
  title: 'Components/editor/MarkdownToolbar',
  component: MarkdownToolbar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof MarkdownToolbar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EditorMode: Story = {
  args: {
    editorView: undefined,
    viewMode: 'editor',
    onViewModeChange: fn(),
  },
};

export const SplitMode: Story = {
  args: {
    editorView: undefined,
    viewMode: 'split',
    onViewModeChange: fn(),
  },
};

export const PreviewMode: Story = {
  args: {
    editorView: undefined,
    viewMode: 'preview',
    onViewModeChange: fn(),
  },
};

export const PickImage: Story = {
  args: {
    editorView: undefined,
    viewMode: 'editor',
    onViewModeChange: fn(),
    onPickImages: fn(),
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByTitle('Insert image'));
    await expect(args.onPickImages).toHaveBeenCalledTimes(1);
  },
};
