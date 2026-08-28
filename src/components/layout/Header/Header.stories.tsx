import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { Header } from './Header';

const meta = {
  title: 'Components/layout/Header',
  component: Header,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof Header>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    onOpenSettings: fn(),
  },
};

export const SidebarClosed: Story = {
  args: {
    isOpen: false,
    onMenuClick: fn(),
    onOpenSettings: fn(),
  },
};
