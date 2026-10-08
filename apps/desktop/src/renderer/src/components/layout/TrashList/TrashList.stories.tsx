import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import { TrashList } from './TrashList';
import { mockTrashedNotes } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/layout/TrashList',
  component: TrashList,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="w-64 bg-app-sidebar text-app-text-primary">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TrashList>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  notes: mockTrashedNotes,
  onRestore: fn(),
  onPurge: fn(),
  onPurgeAll: fn(),
};

export const Default: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('2 trashed')).toBeTruthy();
    expect(canvas.getByText('draft idea')).toBeTruthy();
  },
};

export const UntitledShownAsLabel: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas }) => {
    // 空タイトルのノートは "Untitled" と表示する
    expect(canvas.getByText('Untitled')).toBeTruthy();
  },
};

export const Empty: Story = {
  args: {
    ...baseArgs,
    notes: [],
  },
  play: async ({ canvas }) => {
    expect(canvas.getByText('Trash is empty')).toBeTruthy();
    // 空のときは Empty trash ボタンは表示しない
    expect(canvas.queryByRole('button', { name: 'Empty trash' })).toBeNull();
  },
};

export const RestoreNote: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Restore draft idea' }),
    );
    expect(args.onRestore).toHaveBeenCalledWith('note-deleted-recent');
  },
};

export const PurgeNote: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Purge draft idea' }),
    );
    expect(args.onPurge).toHaveBeenCalledWith('note-deleted-recent');
  },
};

export const EmptyTrash: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Empty trash' }),
    );
    expect(args.onPurgeAll).toHaveBeenCalled();
  },
};