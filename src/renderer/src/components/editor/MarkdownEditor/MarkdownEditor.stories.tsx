import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { MarkdownEditor } from './MarkdownEditor';
import { sampleMarkdown } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/editor/MarkdownEditor',
  component: MarkdownEditor,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MarkdownEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  title: 'Note App',
  content: sampleMarkdown,
  onTitleChange: fn(),
  onContentChange: fn(),
  onViewModeChange: fn(),
};

export const SplitView: Story = {
  args: {
    ...baseArgs,
    viewMode: 'split',
  },
};

export const EditorOnly: Story = {
  args: {
    ...baseArgs,
    viewMode: 'editor',
  },
};

export const PreviewOnly: Story = {
  args: {
    ...baseArgs,
    viewMode: 'preview',
  },
};

export const EmptyDocument: Story = {
  args: {
    ...baseArgs,
    title: 'Untitled',
    content: '',
    viewMode: 'split',
  },
};
