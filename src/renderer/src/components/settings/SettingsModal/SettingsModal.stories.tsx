import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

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

const baseArgs = {
  open: true,
  onClose: fn(),
  themeId: 'one-dark',
  onSelectTheme: fn(),
  fontSettings: DEFAULT_FONT_SETTINGS,
  onChangeFontSettings: fn(),
  tursoDatabaseUrl: '',
  tursoToken: '',
  onChangeSync: fn(),
  onSyncNow: fn(),
  syncStatus: {
    configured: false,
    mode: 'local',
    ok: true,
    error: null,
    recovered: false,
  },
};

export const Open: Story = {
  args: baseArgs,
};

export const WithSyncConfigured: Story = {
  args: {
    ...baseArgs,
    tursoDatabaseUrl: 'libsql://demo.turso.io',
    tursoToken: 'demo',
    syncStatus: {
      configured: true,
      mode: 'remote',
      ok: true,
      error: null,
      recovered: false,
    },
  },
};

export const WithSyncError: Story = {
  args: {
    ...baseArgs,
    tursoDatabaseUrl: 'libsql://demo.turso.io',
    tursoToken: 'demo',
    syncStatus: {
      configured: true,
      mode: 'remote',
      ok: false,
      error: 'Sync(PullDb(401, "Unauthorized: empty JWT token"))',
      recovered: false,
    },
  },
};

export const LightThemeSelected: Story = {
  args: {
    ...baseArgs,
    themeId: 'light',
    fontSettings: { ui: 'Hiragino Sans', editor: 'Menlo', size: 16 },
  },
};

export const Closed: Story = {
  args: {
    ...baseArgs,
    open: false,
  },
};
