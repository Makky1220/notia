import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { TreeItem } from './TreeItem';
import { mockFolderTree, mockSelectedNote } from '../../__fixtures__/mock-data';
import type { TreeNode } from '#preload/index.d';

const projectsFolder = mockFolderTree[0];
const readmeFile = mockFolderTree[2];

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

export const FolderExpanded: Story = {
  args: {
    node: projectsFolder as TreeNode,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onDeleteNode: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set([projectsFolder.path]),
    onToggleFolder: fn(),
  },
};

export const FolderCollapsed: Story = {
  args: {
    node: projectsFolder as TreeNode,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onDeleteNode: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

export const FileUnselected: Story = {
  args: {
    node: readmeFile,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onDeleteNode: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

export const FileSelected: Story = {
  args: {
    node: mockSelectedNote,
    depth: 1,
    selectedNote: mockSelectedNote,
    onSelectNote: fn(),
    onDeleteNode: fn(),
    onRenameNode: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};

export const Renaming: Story = {
  args: {
    node: readmeFile,
    depth: 0,
    selectedNote: null,
    onSelectNote: fn(),
    onDeleteNode: fn(),
    onRenameNode: fn(),
    renameTarget: readmeFile.path,
    onClearRenameTarget: fn(),
    expandedFolders: new Set(),
    onToggleFolder: fn(),
  },
};
