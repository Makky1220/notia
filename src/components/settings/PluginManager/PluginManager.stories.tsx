import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { PluginManager } from './PluginManager';

const meta = {
  title: 'Components/settings/PluginManager',
  component: PluginManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
} satisfies Meta<typeof PluginManager>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    activeThemeId: 'default-dark',
    onPluginsChanged: fn(),
  },
};

export const LightThemeActive: Story = {
  args: {
    activeThemeId: 'light',
    onPluginsChanged: fn(),
  },
};
