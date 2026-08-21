import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { ContextMenu } from './ContextMenu';

const meta = {
  title: 'Components/ui/ContextMenu',
  component: ContextMenu,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen bg-app-bg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ContextMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    position: { x: 120, y: 120 },
    items: [
      { label: 'Rename', onClick: fn() },
      { label: 'Duplicate', onClick: fn() },
      { label: 'Delete', onClick: fn(), danger: true },
    ],
    onClose: fn(),
  },
};

export const DangerOnly: Story = {
  args: {
    position: { x: 320, y: 200 },
    items: [{ label: 'Delete Folder', onClick: fn(), danger: true }],
    onClose: fn(),
  },
};
