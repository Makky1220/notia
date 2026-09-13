import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { NoteSidebar } from './NoteSidebar';
import { mockFolderTree, mockSelectedNote } from '../../__fixtures__/mock-data';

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
  notesFolder: '/Users/demo/notes',
  folderTree: mockFolderTree,
  selectedNote: mockSelectedNote,
  onSelectNote: fn(),
  onCreateNote: fn(),
  onCreateFolder: fn(),
  onCreateDailyNote: fn(),
  onDeleteNode: fn(),
  onRenameNode: fn(),
  onChangeFolder: fn(),
  expandedFolders: new Set<number>([1]),
  onToggleFolder: fn(),
  onCalendarSelectNote: fn(),
  onCalendarCreateDailyNote: fn(),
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
    folderTree: [],
    selectedNote: null,
  },
};

export const NoFolder: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    notesFolder: '',
    folderTree: [],
    selectedNote: null,
  },
};
