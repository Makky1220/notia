import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';
import { createRef, useState, type ComponentProps } from 'react';

import { NoteSidebar } from './NoteSidebar';
import {
  mockFolderTree,
  mockGitStatus,
  mockSearchResults,
  mockSelectedNote,
} from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/layout/NoteSidebar',
  component: NoteSidebar,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="flex h-screen bg-app-bg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NoteSidebar>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  isOpen: true,
  onClose: fn(),
  folderPath: '/Users/demo/notes',
  folderTree: mockFolderTree,
  selectedNote: mockSelectedNote,
  onSelectNote: fn(),
  onCreateNote: fn(),
  onCreateFolder: fn(),
  onCreateDailyNote: fn(),
  onDeleteNode: fn(),
  onRenameNode: fn(),
  onChangeFolder: fn(),
  onOpenSettings: fn(),
  expandedFolders: new Set(['/notes/projects']),
  onToggleFolder: fn(),
  gitStatus: mockGitStatus,
  isGitRepo: true,
  onGitInit: fn(),
  onGitStage: fn(),
  onGitUnstage: fn(),
  onGitCommit: fn(),
  onGitPush: fn(),
  onGitPull: fn(),
  onGitAddRemote: fn(),
  onOpenDiff: fn(),
  onRefreshGitStatus: fn(),
  onCalendarSelectNote: fn(),
  onCalendarCreateDailyNote: fn(),
  searchQuery: '',
  onSearchQueryChange: fn(),
  searchResults: [],
  searchInputRef: createRef<HTMLInputElement>(),
};

export const FileTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
  },
};

export const GitTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'git',
    onSidebarTabChange: fn(),
  },
};

export const EmptyTree: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    folderTree: [],
    selectedNote: null,
  },
};

const StatefulSidebar = (args: ComponentProps<typeof NoteSidebar>) => {
  const [query, setQuery] = useState('');
  return (
    <NoteSidebar
      {...args}
      searchQuery={query}
      onSearchQueryChange={(next) => {
        setQuery(next);
        args.onSearchQueryChange(next);
      }}
    />
  );
};

export const SearchResults: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    searchQuery: 'note',
    searchResults: mockSearchResults,
  },
  play: async ({ canvas, args }) => {
    expect(canvas.getByText('note-app')).toBeTruthy();
    expect(canvas.getByText('projects/ideas')).toBeTruthy();
    await userEvent.click(canvas.getByText('note-app'));
    expect(args.onSelectNote).toHaveBeenCalledWith({
      name: 'note-app',
      path: '/notes/projects/note-app.md',
      type: 'file',
    });
  },
};

export const SearchEmpty: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    searchQuery: 'zzz',
    searchResults: [],
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('No matching notes')).toBeTruthy();
  },
};

export const SearchTyping: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
  },
  render: (args) => <StatefulSidebar {...args} />,
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('textbox', { name: 'Search notes' });
    await userEvent.type(input, 'side');
    await expect(input).toHaveValue('side');
    expect(args.onSearchQueryChange).toHaveBeenLastCalledWith('side');
  },
};

export const SearchEscapeClears: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
  },
  render: (args) => <StatefulSidebar {...args} />,
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('textbox', { name: 'Search notes' });
    await userEvent.type(input, 'side');
    await expect(input).toHaveValue('side');
    await userEvent.keyboard('{Escape}');
    await expect(input).toHaveValue('');
    expect(args.onSearchQueryChange).toHaveBeenLastCalledWith('');
  },
};
