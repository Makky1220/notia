import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_SETTINGS,
  loadSettings,
  mergeSettings,
  resolveSettingsPath,
  saveSettings,
  updateSettings,
} from './settings';

let configDir: string;

beforeEach(() => {
  configDir = mkdtempSync(join(tmpdir(), 'napp-settings-'));
  process.env.XDG_CONFIG_HOME = configDir;
});

afterEach(() => {
  delete process.env.XDG_CONFIG_HOME;
  rmSync(configDir, { recursive: true, force: true });
});

function tempFiles(): string[] {
  const root = dirname(resolveSettingsPath());
  return readdirSync(root).filter((name) => name.startsWith('settings.json'));
}

describe('settings store', () => {
  it('persists settings as valid JSON that round-trips', async () => {
    const settings = mergeSettings({
      themeId: 'nord',
      fontSettings: { ui: 'PlemolJP', editor: 'SF Mono Rounded', size: 16 },
    });
    await saveSettings(settings);
    expect(await loadSettings()).toEqual(settings);
    expect(JSON.parse(readFileSync(resolveSettingsPath(), 'utf-8'))).toEqual(
      settings,
    );
  });

  it('serializes concurrent updates without temp leftovers or lost fields', async () => {
    const runs = Array.from({ length: 25 }, (_, i) =>
      updateSettings({ themeId: `theme-${i}` }),
    );
    await Promise.all(runs);
    await Promise.all([
      updateSettings({
        fontSettings: { ui: 'Ui Font', editor: 'Mono', size: 18 },
      }),
      updateSettings({ disabledPlugins: ['a', 'b'] }),
      updateSettings({ notesFolder: '/tmp/notes' }),
    ]);

    const loaded = await loadSettings();
    expect(loaded).not.toBeNull();
    expect(loaded?.fontSettings).toEqual({
      ui: 'Ui Font',
      editor: 'Mono',
      size: 18,
    });
    expect(loaded?.disabledPlugins).toEqual(['a', 'b']);
    expect(loaded?.notesFolder).toBe('/tmp/notes');
    expect(loaded?.themeId).toMatch(/^theme-\d+$/);
    expect(tempFiles().filter((name) => name.includes('.tmp'))).toEqual([]);
  });

  it('does not lose a field when two updates race', async () => {
    await saveSettings(
      mergeSettings({
        themeId: 'base',
        fontSettings: { ui: 'a', editor: 'b', size: 12 },
      }),
    );
    await Promise.all([
      updateSettings({ themeId: 'one-dark' }),
      updateSettings({
        fontSettings: { ui: 'z', editor: 'y', size: 14 },
      }),
      updateSettings({ notesFolder: '/x' }),
    ]);
    const loaded = await loadSettings();
    expect(loaded?.themeId).toBe('one-dark');
    expect(loaded?.fontSettings.ui).toBe('z');
    expect(loaded?.notesFolder).toBe('/x');
  });

  it('recovers a corrupt settings file by backing it up', async () => {
    const filePath = resolveSettingsPath();
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, '{ not valid json ]', 'utf-8');

    expect(await loadSettings()).toBeNull();
    expect(readFileSync(`${filePath}.bak`, 'utf-8')).toBe('{ not valid json ]');
    expect(tempFiles().filter((name) => name.includes('.bak'))).toHaveLength(1);
  });

  it('treats a missing settings file as null and allows rescue writes', async () => {
    expect(await loadSettings()).toBeNull();
    const next = await updateSettings({ themeId: 'nord' });
    expect(next.themeId).toBe('nord');
    expect(await loadSettings()).toEqual(
      mergeSettings({ ...DEFAULT_SETTINGS, themeId: 'nord' }),
    );
  });
});
