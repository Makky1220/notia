import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { SettingsModal } from './SettingsModal';
import { DEFAULT_FONT_SETTINGS } from '@/lib/fonts';

const meta = {
  title: 'Components/settings/SettingsModal',
  component: SettingsModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof SettingsModal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Open: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'one-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    vimMode: true,
    onVimModeChange: fn(),
  },
};

export const LightThemeSelected: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'light',
    onSelectTheme: fn(),
    fontSettings: { ui: 'Hiragino Sans', editor: 'Menlo', size: 16 },
    onChangeFontSettings: fn(),
    vimMode: false,
    onVimModeChange: fn(),
  },
};

export const Closed: Story = {
  args: {
    open: false,
    onClose: fn(),
    themeId: 'one-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    vimMode: false,
    onVimModeChange: fn(),
  },
};
