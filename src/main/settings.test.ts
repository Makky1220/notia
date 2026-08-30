import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  loadSettings,
  updateSettings,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
  SETTINGS_VERSION,
  defaultSettings,
  mergeSettings,
  toCamel,
  toSnake,
} from './settings';

describe('settings merge & sanitize', () => {
  it('preserves Tauri-compatible snake_case shape', () => {
    const merged = mergeSettings(
      { vim_mode: true, font_settings: { size: 20 } },
      defaultSettings(),
    );
    expect(merged.vim_mode).toBe(true);
    expect(merged.font_settings.size).toBe(20);
    expect(merged.theme_id).toBe('default-dark');
    expect(merged.version).toBe(SETTINGS_VERSION);
  });

  it('clamps font size to the supported range', () => {
    expect(
      mergeSettings({ font_settings: { size: 2 } }, defaultSettings())
        .font_settings.size,
    ).toBe(MIN_FONT_SIZE);
    expect(
      mergeSettings({ font_settings: { size: 9000 } }, defaultSettings())
        .font_settings.size,
    ).toBe(MAX_FONT_SIZE);
  });

  it('falls back to current font name for empty values', () => {
    const current = defaultSettings();
    const merged = mergeSettings({ font_settings: { editor: '   ' } }, current);
    expect(merged.font_settings.editor).toBe('SF Mono');
  });

  it('ignores invalid partial fields', () => {
    const current = mergeSettings({ vim_mode: true }, defaultSettings());
    const merged = mergeSettings({ vim_mode: 'yes' as never }, current);
    expect(merged.vim_mode).toBe(true);
  });

  it('maps camelCase<->snake_case', () => {
    const snake = toSnake({
      notesFolder: '/x',
      fontSettings: { ui: 'a', editor: 'b', size: 12 },
    });
    expect(snake.notes_folder).toBe('/x');
    const camel = toCamel({ ...defaultSettings(), notes_folder: '/x' });
    expect(camel.notesFolder).toBe('/x');
  });
});

describe('settings file persistence', () => {
  let base: string;

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), 'note-app-settings-test-'));
  });

  it('returns null when no settings file exists', () => {
    expect(loadSettings(base)).toBeNull();
  });

  it('persists merged settings atomically in snake_case', () => {
    const updated = updateSettings(
      { vimMode: true, fontSettings: { size: 20 } },
      base,
    );
    expect(updated.vimMode).toBe(true);
    expect(updated.fontSettings.size).toBe(20);

    const disk = JSON.parse(
      readFileSync(join(base, 'note-app', 'settings.json'), 'utf8'),
    );
    expect(disk.vim_mode).toBe(true);
    expect(disk.font_settings.size).toBe(20);
    expect(disk.theme_id).toBe('default-dark');

    const reloaded = loadSettings(base);
    expect(reloaded?.fontSettings.size).toBe(20);
  });

  it('reloads partial values merged with defaults', () => {
    updateSettings({ fontSettings: { editor: 'Monaco' } }, base);
    const reloaded = loadSettings(base);
    expect(reloaded?.fontSettings.editor).toBe('Monaco');
    expect(reloaded?.fontSettings.size).toBe(14);
    expect(reloaded?.themeId).toBe('default-dark');
  });

  it('backs up corrupt files to .bak and recreates defaults', () => {
    const dir = join(base, 'note-app');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'settings.json'), 'not-json(', 'utf8');

    expect(loadSettings(base)).toBeNull();
    expect(existsSync(join(dir, 'settings.json.bak'))).toBe(true);

    const after = updateSettings({ themeId: 'kanagawa-wave' }, base);
    expect(after.fontSettings.editor).toBe('SF Mono');
  });

  it('keeps a single persisted source of truth for size clamp', () => {
    updateSettings({ fontSettings: { size: 1 } }, base);
    expect(loadSettings(base)?.fontSettings.size).toBe(MIN_FONT_SIZE);
    updateSettings({ fontSettings: { size: 9999 } }, base);
    expect(loadSettings(base)?.fontSettings.size).toBe(MAX_FONT_SIZE);
  });
});
