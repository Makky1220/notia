import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { NoteSidebar } from './NoteSidebar';
import {
  mockFolderTree,
  mockGitStatus,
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
};

export const FileTab: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
  },
};

export const DisplayImageNodes: Story = {
  args: {
    ...baseArgs,
    sidebarTab: 'file',
    onSidebarTabChange: fn(),
    onSelectImage: fn(),
    expandedFolders: new Set(['/notes/projects', '/notes/projects/assets']),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const screenshot = await canvas.findByText('screenshot.png');
    await userEvent.click(screenshot);
    expect(args.onSelectImage).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'screenshot.png',
        type: 'image',
      }),
    );
    const diagram = await canvas.findByText('diagram.svg');
    await userEvent.click(diagram);
    expect(args.onSelectImage).toHaveBeenCalledTimes(2);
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
