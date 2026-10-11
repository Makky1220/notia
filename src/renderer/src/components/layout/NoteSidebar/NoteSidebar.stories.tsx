import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';
import { createRef, useState, type ComponentProps } from 'react';

import { NoteSidebar } from './NoteSidebar';
import {
  mockFolderTree,
  mockSearchResults,
  mockSelectedNote,
  mockTagFilteredNotes,
  mockTags,
  mockTrashedNotes,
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
  width: 256,
  onWidthChange: fn(),
  onWidthReset: fn(),
  tree: mockFolderTree,
  selectedNote: mockSelectedNote,
  onSelectNote: fn(),
  onCreateNote: fn(),
  onCreateFolder: fn(),
  onCreateDailyNote: fn(),
  onDeleteNode: fn(),
  onRenameNode: fn(),
  onOpenSettings: fn(),
  onImportMarkdown: fn(),
  onExportMarkdown: fn(),
  statusMessage: null,
  expandedFolders: new Set(['folder-projects']),
  onToggleFolder: fn(),
  dailyNotes: [{ date: '2026-08-21', noteId: 'note-2026-08-21' }],
  onCalendarSelectNote: fn(),
  onCalendarCreateDailyNote: fn(),
  searchQuery: '',
  onSearchQueryChange: fn(),
  searchResults: [],
  searchInputRef: createRef<HTMLInputElement>(),
  tags: mockTags,
  selectedTagIds: [],
  onToggleTag: fn(),
  onCreateTag: fn(),
  onRenameTag: fn(),
  onDeleteTag: fn(),
  onClearSelection: fn(),
  tagFilteredNotes: [],
  isTagFiltering: false,
  trashedNotes: mockTrashedNotes,
  onRestoreTrash: fn(),
  onPurgeTrash: fn(),
  onPurgeAllTrash: fn(),
};

export const FileTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
  },
};

export const CalendarTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'calendar',
    onSidebarTabChange: fn(),
  },
};

export const EmptyTree: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    tree: [],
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
    await userEvent.click(canvas.getByText('note-app'));
    expect(args.onSelectNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'note-note-app', type: 'note' }),
    );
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

export const TagsTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'tags',
    onSidebarTabChange: fn(),
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('urgent')).toBeTruthy();
    expect(canvas.getByText('日本語')).toBeTruthy();
  },
};

export const TagsTabEmpty: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'tags',
    onSidebarTabChange: fn(),
    tags: [],
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('No tags yet')).toBeTruthy();
  },
};

export const TagsTabWithSelection: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'tags',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag-urgent'],
  },
  play: async ({ canvas, args }) => {
    expect(canvas.getByText('1 selected')).toBeTruthy();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Clear tag selection' }),
    );
    expect(args.onClearSelection).toHaveBeenCalled();
  },
};

export const TrashTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'trash',
    onSidebarTabChange: fn(),
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('2 trashed')).toBeTruthy();
    expect(canvas.getByText('draft idea')).toBeTruthy();
  },
};

export const TrashTabEmpty: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'trash',
    onSidebarTabChange: fn(),
    trashedNotes: [],
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('Trash is empty')).toBeTruthy();
  },
};

export const TrashTabOperations: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'trash',
    onSidebarTabChange: fn(),
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Restore draft idea' }),
    );
    expect(args.onRestoreTrash).toHaveBeenCalledWith('note-deleted-recent');
    await userEvent.click(
      canvas.getByRole('button', { name: 'Purge draft idea' }),
    );
    expect(args.onPurgeTrash).toHaveBeenCalledWith('note-deleted-recent');
    await userEvent.click(canvas.getByRole('button', { name: 'Empty trash' }));
    expect(args.onPurgeAllTrash).toHaveBeenCalled();
  },
};

export const TagFilterResults: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag-urgent', 'tag-work'],
    isTagFiltering: true,
    tagFilteredNotes: mockTagFilteredNotes,
  },
  play: async ({ canvas, args }) => {
    expect(canvas.getByText('2 tagged notes')).toBeTruthy();
    await userEvent.click(canvas.getByText('README'));
    expect(args.onSelectNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'note-readme', type: 'note' }),
    );
  },
};

export const TagFilterEmpty: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag-urgent'],
    isTagFiltering: true,
    tagFilteredNotes: [],
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('No notes with these tags')).toBeTruthy();
  },
};

export const TagFilterUntitled: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag-urgent'],
    isTagFiltering: true,
    tagFilteredNotes: [
      { id: 'note-untitled', title: '', folderId: null, updatedAt: 0 },
    ],
  },
  play: async ({ canvas, args }) => {
    // タグ付き一覧でも空タイトルは "Untitled" と出す
    await userEvent.click(canvas.getByText('Untitled'));
    expect(args.onSelectNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'note-untitled', type: 'note' }),
    );
  },
};
