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
  args: {
    locale: 'en',
    onChangeLocale: fn(),
    transparentBackground: false,
    onChangeTransparentBackground: fn(),
    livePreview: false,
    onChangeLivePreview: fn(),
    vimMode: false,
    onChangeVimMode: fn(),
    platform: 'darwin',
    currentVersion: '0.0.0',
    updateStatus: null,
    isCheckingForUpdates: false,
    onCheckForUpdates: fn(),
    onInstallUpdate: fn(),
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

export const TransparentBackground: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'default-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    vaultPath: '/Users/me/Notes',
    gitEnabled: true,
    onChooseVault: fn(),
    transparentBackground: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Appearance')).toBeTruthy();
    const toggle = canvas.getByRole('checkbox', {
      name: /Transparent background/i,
    }) as HTMLInputElement;
    await expect(toggle.checked).toBe(true);
    await expect(toggle.disabled).toBe(false);
  },
};

export const TransparencyUnsupported: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'default-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    vaultPath: '/Users/me/Notes',
    gitEnabled: true,
    onChooseVault: fn(),
    platform: 'linux',
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText('Not supported on this platform.'),
    ).toBeTruthy();
    const toggle = canvas.getByRole('checkbox', {
      name: /Transparent background/i,
    }) as HTMLInputElement;
    await expect(toggle.disabled).toBe(true);
  },
};

export const LivePreviewEnabled: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'default-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    vaultPath: '/Users/me/Notes',
    gitEnabled: true,
    onChooseVault: fn(),
    livePreview: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Editor')).toBeTruthy();
    const toggle = canvas.getByRole('checkbox', {
      name: /Live preview/i,
    }) as HTMLInputElement;
    await expect(toggle.checked).toBe(true);
    await expect(toggle.disabled).toBe(false);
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
    await expect(canvas.getByText('Keybindings')).toBeTruthy();
    await expect(canvas.getByText('Search notes')).toBeTruthy();
    // Mac-rendered glyph for the `ctrl+k` override (formatCombo on macOS).
    await expect(canvas.getByText('⌃K')).toBeTruthy();
    await expect(canvas.getByText('Reset all')).toBeTruthy();
  },
};

export const GraphSection: Story = {
  args: {
    open: true,
    onClose: fn(),
    themeId: 'one-dark',
    onSelectTheme: fn(),
    fontSettings: DEFAULT_FONT_SETTINGS,
    onChangeFontSettings: fn(),
    graphSettings: { linkDistance: 1.2, gravity: 4 },
    onChangeGraphSettings: fn(),
    vaultPath: '/Users/me/Notes',
    gitEnabled: true,
    onChooseVault: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Graph')).toBeTruthy();
    await expect(
      canvas.getByRole('slider', { name: /Link distance/i }),
    ).toBeTruthy();
    await expect(
      canvas.getByRole('slider', { name: /Center gravity/i }),
    ).toBeTruthy();
    await expect(
      canvas.getByRole('button', { name: 'Reset to defaults' }),
    ).toBeTruthy();
    // 渡した値が数値表示に反映されている
    await expect(canvas.getByText('1.20')).toBeTruthy();
    await expect(canvas.getByText('4.0')).toBeTruthy();
  },
};
