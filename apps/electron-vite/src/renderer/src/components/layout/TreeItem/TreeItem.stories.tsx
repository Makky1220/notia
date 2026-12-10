import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';

import { TreeItem } from './TreeItem';
import { mockFolderTree, mockSelectedNote } from '../../__fixtures__/mock-data';
import type { TreeItem as TreeItemType } from '#preload/index.d';

const projectsFolder = mockFolderTree[0];

const meta = {
  title: 'Components/layout/TreeItem',
  component: TreeItem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story) => (
      <div className="w-64 rounded-lg border border-app-border bg-app-sidebar p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TreeItem>;

export default meta;

type Story = StoryObj<typeof meta>;

const noteNode: TreeItemType = {
  type: 'note',
  id: 'note-readme',
  name: 'README',
  title: 'README',
  folderId: null,
  updatedAt: 4,
};

export const FolderExpanded: Story = {
  args: {
    node: projectsFolder,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set([projectsFolder.id]),
    onToggleFolder: fn(),
  },
};

export const FolderCollapsed: Story = {
  args: {
    node: projectsFolder,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

export const FileUnselected: Story = {
  args: {
    node: noteNode,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

export const FileSelected: Story = {
  args: {
    node: noteNode,
    depth: 1,
    selectedNote: mockSelectedNote,
    onSelectNote: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

export const Renaming: Story = {
  args: {
    node: noteNode,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onRenameNode: fn(),
    renameTarget: noteNode.id,
    onClearRenameTarget: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

const untitledNoteNode: TreeItemType = {
  ...noteNode,
  id: 'note-untitled',
  name: '',
  title: '',
};

export const FileUntitled: Story = {
  args: {
    node: untitledNoteNode,
    depth: 1,
    selectedNote: null,
    onSelectNote: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
  play: async ({ canvas }) => {
    // 新規ノートは空タイトルで作成されるため、一覧では "Untitled" と出す
    await expect(canvas.getByText('Untitled')).toBeTruthy();
  },
};
