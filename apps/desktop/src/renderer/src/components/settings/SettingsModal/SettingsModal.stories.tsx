import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';

import { SettingsModal } from './SettingsModal';
import { DEFAULT_FONT_SETTINGS } from '#renderer/lib/fonts';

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
    vaultPath: '/Users/me/Notes',
    gitEnabled: true,
    onChooseVault: fn(),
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
    vaultPath: '/Users/me/Notes',
    gitEnabled: true,
    onChooseVault: fn(),
  },
};

export const GitMissing: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'one-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    vaultPath: '/Users/me/Notes',
    gitEnabled: false,
    onChooseVault: fn(),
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
    vaultPath: null,
    gitEnabled: true,
    onChooseVault: fn(),
  },
};

export const Keybindings: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'one-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    keymapOverrides: { 'app.search-notes': 'ctrl+k' },
    onChangeKeymap: fn(),
    onKeymapCaptureChange: fn(),
    vaultPath: null,
    gitEnabled: true,
    onChooseVault: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(canvas.getByText('Keybindings')).toBeTruthy();
    expect(canvas.getByText('Search notes')).toBeTruthy();
    // Mac-rendered glyph for the `ctrl+k` override (formatCombo on macOS).
    expect(canvas.getByText('⌃K')).toBeTruthy();
    expect(canvas.getByText('Reset all')).toBeTruthy();
  },
};
