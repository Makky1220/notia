import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { MarkdownEditor } from './MarkdownEditor';
import { mockDiffTab, mockNoteTab } from '../../__fixtures__/mock-data';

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
  notesFolder: '/tmp/vault',
  onContentChange: fn(),
  onSave: fn(),
  onRename: fn(),
  onViewModeChange: fn(),
};

export const SplitView: Story = {
  args: {
    ...baseArgs,
    activeTab: mockNoteTab,
    viewMode: 'split',
  },
};

export const EditorOnly: Story = {
  args: {
    ...baseArgs,
    activeTab: mockNoteTab,
    viewMode: 'editor',
  },
};

export const PreviewOnly: Story = {
  args: {
    ...baseArgs,
    activeTab: mockNoteTab,
    viewMode: 'preview',
  },
};

export const DiffTab: Story = {
  args: {
    ...baseArgs,
    activeTab: mockDiffTab,
    viewMode: 'editor',
  },
};

export const NoTabSelected: Story = {
  args: {
    ...baseArgs,
    activeTab: null,
    viewMode: 'split',
  },
};
