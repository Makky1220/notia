import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadSettings, updateSettings } from './settings';

describe('settings persistence', () => {
  let configDir: string;

  beforeEach(async () => {
    configDir = await fs.mkdtemp(join(tmpdir(), 'note-app-settings-'));
    process.env.XDG_CONFIG_HOME = configDir;
  });

  afterEach(async () => {
    delete process.env.XDG_CONFIG_HOME;
    await fs.rm(configDir, { recursive: true, force: true });
  });

  it('applies concurrent partial updates without losing fields', async () => {
    await Promise.all([
      updateSettings({ themeId: 'one' }),
      updateSettings({ notesFolder: '/tmp/notes' }),
      updateSettings({ disabledPlugins: ['plugin-a'] }),
    ]);

    const saved = await loadSettings();
    expect(saved?.themeId).toBe('one');
    expect(saved?.notesFolder).toBe('/tmp/notes');
    expect(saved?.disabledPlugins).toEqual(['plugin-a']);
  });

  it('serializes rapid bursts of updates without rename ENOENT', async () => {
    const updates = Array.from({ length: 20 }, (_, i) =>
      updateSettings({
        fontSettings: {
          ui: 'system-ui',
          editor: 'SF Mono',
          size: 10 + (i % 5),
        },
      }),
    );

    await expect(Promise.all(updates)).resolves.toHaveLength(20);

    const saved = await loadSettings();
    expect(saved).not.toBeNull();
    expect(saved!.fontSettings.size).toBeGreaterThanOrEqual(10);
  });
});
