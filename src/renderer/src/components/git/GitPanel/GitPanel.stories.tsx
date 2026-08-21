import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { GitPanel } from './GitPanel';
import {
  mockGitStatus,
  mockGitStatusConflicted,
} from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/git/GitPanel',
  component: GitPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story) => (
      <div className="h-[560px] w-80 overflow-hidden rounded-lg border border-app-border bg-app-sidebar">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GitPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  folderPath: '/Users/demo/notes',
  isGitRepo: true,
  onInit: fn(),
  onStage: fn(),
  onUnstage: fn(),
  onCommit: fn(),
  onPush: fn(),
  onPull: fn(),
  onAddRemote: fn(),
  onOpenDiff: fn(),
  onRefreshStatus: fn(),
};

export const WithChanges: Story = {
  args: {
    ...baseArgs,
    gitStatus: mockGitStatus,
  },
};

export const Clean: Story = {
  args: {
    ...baseArgs,
    gitStatus: {
      isRepo: true,
      branch: 'main',
      hasRemote: true,
    },
  },
};

export const NotARepo: Story = {
  args: {
    ...baseArgs,
    gitStatus: null,
    isGitRepo: false,
  },
};

export const Conflicted: Story = {
  args: {
    ...baseArgs,
    gitStatus: mockGitStatusConflicted,
  },
};
