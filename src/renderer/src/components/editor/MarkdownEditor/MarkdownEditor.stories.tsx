import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';

import { MarkdownEditor } from './MarkdownEditor';
import { mockNoteTab, mockTags } from '../../__fixtures__/mock-data';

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

export const NoTabSelected: Story = {
  args: {
    ...baseArgs,
    activeTab: null,
    viewMode: 'split',
  },
};

export const WithTags: Story = {
  args: {
    ...baseArgs,
    activeTab: mockNoteTab,
    viewMode: 'editor',
    noteTags: mockTags.slice(0, 2),
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('urgent')).toBeTruthy();
    expect(canvas.getByRole('combobox', { name: 'Add tag' })).toBeTruthy();
  },
};

export const WithTagsAllAssigned: Story = {
  args: {
    ...baseArgs,
    activeTab: mockNoteTab,
    viewMode: 'editor',
    noteTags: mockTags,
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('日本語')).toBeTruthy();
    // 全部付け済みなら追加コントロールは出さない
    expect(canvas.queryByRole('combobox', { name: 'Add tag' })).toBeNull();
  },
};
