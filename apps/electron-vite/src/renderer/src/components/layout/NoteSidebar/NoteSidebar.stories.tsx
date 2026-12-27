import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';
import { useState, useRef, type ComponentProps } from 'react';

import { NoteSidebar } from './NoteSidebar';
import {
  mockFolderTree,
  mockSearchResults,
  mockSelectedNote,
  mockTagFilteredNotes,
  mockTags,
  mockTrashedNotes,
} from '../../__fixtures__/mock-data';

// `searchInputRef` is created inside the wrapper instead of living in story
// args: React mutates a ref's `.current` to the DOM node, and Storybook's arg
// type inference recurses forever over that cyclic DOM object.
const NoteSidebarStory = (
  props: Omit<ComponentProps<typeof NoteSidebar>, 'searchInputRef'>,
) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  return <NoteSidebar {...props} searchInputRef={searchInputRef} />;
};

const meta = {
  title: 'Components/layout/NoteSidebar',
  component: NoteSidebarStory,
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
} satisfies Meta<typeof NoteSidebarStory>;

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
  onMoveNote: fn(),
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
  tags: mockTags,
  selectedTagIds: [],
  tagSortMode: 'manual' as const,
  onTagSortModeChange: fn(),
  tagFilterMode: 'any' as const,
  onTagFilterModeChange: fn(),
  untaggedCount: 0,
  isUntaggedView: false,
  onShowUntagged: fn(),
  onToggleTag: fn(),
  onCreateTag: fn(),
  onRenameTag: fn(),
  onDeleteTag: fn(),
  onSetTagColor: fn(),
  onReorderTags: fn(),
  onClearSelection: fn(),
  isTagsCollapsed: true,
  onToggleTagsCollapsed: fn(),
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

const StatefulSidebar = (
  args: Omit<ComponentProps<typeof NoteSidebar>, 'searchInputRef'>,
) => {
  const [query, setQuery] = useState('');
  return (
    <NoteSidebarStory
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
    await expect(canvas.getByText('notia')).toBeTruthy();
    await userEvent.click(canvas.getByText('notia'));
    await expect(args.onSelectNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'note-notia', type: 'note' }),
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
    await expect(canvas.getByText('No matching notes')).toBeTruthy();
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
    await expect(args.onSearchQueryChange).toHaveBeenLastCalledWith('side');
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
    await expect(args.onSearchQueryChange).toHaveBeenLastCalledWith('');
  },
};

export const TagsPanel: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    isTagsCollapsed: false,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('urgent')).toBeTruthy();
    await expect(canvas.getByText('日本語')).toBeTruthy();
  },
};

export const TagsPanelEmpty: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    isTagsCollapsed: false,
    tags: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No tags yet')).toBeTruthy();
  },
};

export const TagsPanelWithSelection: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    isTagsCollapsed: false,
    selectedTagIds: ['tag:urgent'],
  },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByText('1 selected')).toBeTruthy();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Clear tag selection' }),
    );
    await expect(args.onClearSelection).toHaveBeenCalled();
  },
};

export const TagsPanelCollapsed: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    isTagsCollapsed: true,
  },
  play: async ({ canvas, args }) => {
    await expect(canvas.queryByText('urgent')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: /^Tags/ }));
    await expect(args.onToggleTagsCollapsed).toHaveBeenCalled();
  },
};

export const TrashTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'trash',
    onSidebarTabChange: fn(),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('2 trashed')).toBeTruthy();
    await expect(canvas.getByText('draft idea')).toBeTruthy();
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
    await expect(canvas.getByText('Trash is empty')).toBeTruthy();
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
    await expect(args.onRestoreTrash).toHaveBeenCalledWith(
      'note-deleted-recent',
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Purge draft idea' }),
    );
    await expect(args.onPurgeTrash).toHaveBeenCalledWith('note-deleted-recent');
    await userEvent.click(canvas.getByRole('button', { name: 'Empty trash' }));
    await expect(args.onPurgeAllTrash).toHaveBeenCalled();
  },
};

export const TagFilterResults: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag:urgent', 'tag:work'],
    isTagFiltering: true,
    tagFilteredNotes: mockTagFilteredNotes,
  },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByText('2 tagged notes')).toBeTruthy();
    await userEvent.click(canvas.getByText('README'));
    await expect(args.onSelectNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'note-readme', type: 'note' }),
    );
  },
};

export const TagFilterEmpty: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag:urgent'],
    isTagFiltering: true,
    tagFilteredNotes: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No notes with these tags')).toBeTruthy();
  },
};

export const TagFilterAllModeBadge: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag:urgent', 'tag:work'],
    tagFilterMode: 'all',
    isTagFiltering: true,
    tagFilteredNotes: mockTagFilteredNotes,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('2 tagged notes · All')).toBeTruthy();
  },
};

export const UntaggedFilterResults: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    isUntaggedView: true,
    tagFilteredNotes: [
      { id: 'note-loose', title: 'loose', folderId: null, updatedAt: 0 },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('1 untagged notes')).toBeTruthy();
    await expect(canvas.getByText('loose')).toBeTruthy();
  },
};

export const TagFilterUntitled: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    selectedTagIds: ['tag:urgent'],
    isTagFiltering: true,
    tagFilteredNotes: [
      { id: 'note-untitled', title: '', folderId: null, updatedAt: 0 },
    ],
  },
  play: async ({ canvas, args }) => {
    // タグ付き一覧でも空タイトルは "Untitled" と出す
    await userEvent.click(canvas.getByText('Untitled'));
    await expect(args.onSelectNote).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'note-untitled', type: 'note' }),
    );
  },
};
