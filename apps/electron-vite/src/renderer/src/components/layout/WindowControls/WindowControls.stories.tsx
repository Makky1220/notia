import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import { WindowControls } from './WindowControls';

const meta = {
  title: 'Components/layout/WindowControls',
  component: WindowControls,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  args: {
    locale: 'en',
    isMaximized: false,
    onMinimize: fn(),
    onToggleMaximize: fn(),
    onClose: fn(),
  },
  decorators: [
    (Story) => (
      <div className="bg-app-base">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WindowControls>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas, args }) => {
    const minimize = canvas.getByRole('button', { name: 'Minimize' });
    const maximize = canvas.getByRole('button', { name: 'Maximize' });
    const close = canvas.getByRole('button', { name: 'Close' });

    await userEvent.click(minimize);
    await expect(args.onMinimize).toHaveBeenCalledTimes(1);

    await userEvent.click(maximize);
    await expect(args.onToggleMaximize).toHaveBeenCalledTimes(1);

    await userEvent.click(close);
    await expect(args.onClose).toHaveBeenCalledTimes(1);
  },
};

export const Maximized: Story = {
  args: {
    isMaximized: true,
  },
  play: async ({ canvas, args }) => {
    const restore = canvas.getByRole('button', { name: 'Restore' });
    await expect(canvas.queryByRole('button', { name: 'Maximize' })).toBeNull();

    await userEvent.click(restore);
    await expect(args.onToggleMaximize).toHaveBeenCalledTimes(1);
  },
};
