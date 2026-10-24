import { describe, expect, it } from 'vite-plus/test';

import { DEFAULT_SETTINGS, mergeSettings } from './settings-model';

describe('mergeSettings vault', () => {
  it('defaults vault.path to null when absent', () => {
    expect(DEFAULT_SETTINGS.vault).toEqual({ path: null });
    expect(mergeSettings({}).vault.path).toBeNull();
    expect(mergeSettings({ vault: {} }).vault.path).toBeNull();
  });

  it('round-trips a non-empty string path', () => {
    expect(mergeSettings({ vault: { path: '/notes/vault' } }).vault.path).toBe(
      '/notes/vault',
    );
  });

  it('trims surrounding whitespace from a path', () => {
    expect(
      mergeSettings({ vault: { path: '  /notes/vault  ' } }).vault.path,
    ).toBe('/notes/vault');
  });

  it('rejects empty, whitespace, non-string, and non-object vault values', () => {
    const rejected: unknown[] = [
      '',
      '   ',
      42,
      true,
      null,
      undefined,
      { nested: true },
      ['/notes/vault'],
    ];
    for (const path of rejected) {
      expect(mergeSettings({ vault: { path } }).vault.path).toBeNull();
    }

    // A `vault` value that is not an object also falls back to the default.
    expect(mergeSettings({ vault: 'nope' }).vault.path).toBeNull();
    expect(mergeSettings({ vault: null }).vault.path).toBeNull();
  });

  it('does not disturb the other settings', () => {
    const merged = mergeSettings({
      themeId: 'custom',
      disabledPlugins: ['p1'],
      trash: { retentionDays: 7 },
      vault: { path: '/notes/vault' },
    });

    expect(merged.themeId).toBe('custom');
    expect(merged.disabledPlugins).toEqual(['p1']);
    expect(merged.trash).toEqual({ retentionDays: 7 });
    expect(merged.vault).toEqual({ path: '/notes/vault' });
    expect(merged.fontSettings).toEqual(DEFAULT_SETTINGS.fontSettings);
    expect(merged.keymap).toEqual({});
  });
});

describe('mergeSettings appearance', () => {
  it('defaults transparentBackground to false', () => {
    expect(DEFAULT_SETTINGS.appearance).toEqual({
      transparentBackground: false,
    });
    expect(mergeSettings({}).appearance.transparentBackground).toBe(false);
    expect(
      mergeSettings({ appearance: {} }).appearance.transparentBackground,
    ).toBe(false);
  });

  it('round-trips a true value', () => {
    expect(
      mergeSettings({ appearance: { transparentBackground: true } }).appearance
        .transparentBackground,
    ).toBe(true);
  });

  it('coerces non-boolean values to false', () => {
    const rejected: unknown[] = ['true', 1, 0, null, undefined, {}, []];
    for (const transparentBackground of rejected) {
      expect(
        mergeSettings({ appearance: { transparentBackground } }).appearance
          .transparentBackground,
      ).toBe(false);
    }
    expect(
      mergeSettings({ appearance: 'on' }).appearance.transparentBackground,
    ).toBe(false);
  });
});

describe('mergeSettings editor', () => {
  it('defaults livePreview and vimMode to false', () => {
    expect(DEFAULT_SETTINGS.editor).toEqual({
      livePreview: false,
      vimMode: false,
    });
    expect(mergeSettings({}).editor.livePreview).toBe(false);
    expect(mergeSettings({}).editor.vimMode).toBe(false);
    expect(mergeSettings({ editor: {} }).editor.livePreview).toBe(false);
    expect(mergeSettings({ editor: {} }).editor.vimMode).toBe(false);
  });

  it('round-trips a true value', () => {
    expect(
      mergeSettings({ editor: { livePreview: true } }).editor.livePreview,
    ).toBe(true);
    expect(mergeSettings({ editor: { vimMode: true } }).editor.vimMode).toBe(
      true,
    );
  });

  it('coerces non-boolean values to false', () => {
    const rejected: unknown[] = ['true', 1, 0, null, undefined, {}, []];
    for (const livePreview of rejected) {
      expect(
        mergeSettings({ editor: { livePreview } }).editor.livePreview,
      ).toBe(false);
    }
    for (const vimMode of rejected) {
      expect(mergeSettings({ editor: { vimMode } }).editor.vimMode).toBe(false);
    }
    expect(mergeSettings({ editor: 'on' }).editor.livePreview).toBe(false);
    expect(mergeSettings({ editor: 'on' }).editor.vimMode).toBe(false);
  });

  it('does not disturb the other settings', () => {
    const merged = mergeSettings({
      themeId: 'custom',
      appearance: { transparentBackground: true },
      editor: { livePreview: true },
    });

    expect(merged.themeId).toBe('custom');
    expect(merged.appearance.transparentBackground).toBe(true);
    expect(merged.editor.livePreview).toBe(true);
    expect(merged.fontSettings).toEqual(DEFAULT_SETTINGS.fontSettings);
    expect(merged.keymap).toEqual({});
  });
});

describe('mergeSettings graph', () => {
  it('defaults the graph section', () => {
    expect(DEFAULT_SETTINGS.graph).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
    expect(mergeSettings({}).graph).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
    expect(mergeSettings({ graph: {} }).graph).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
  });

  it('round-trips valid values', () => {
    const merged = mergeSettings({
      graph: { linkDistance: 1.25, gravity: 4.5 },
    });
    expect(merged.graph.linkDistance).toBe(1.25);
    expect(merged.graph.gravity).toBe(4.5);
  });

  it('clamps out-of-range values', () => {
    expect(
      mergeSettings({ graph: { linkDistance: 99 } }).graph.linkDistance,
    ).toBe(2);
    expect(mergeSettings({ graph: { gravity: 999 } }).graph.gravity).toBe(10);
    expect(
      mergeSettings({ graph: { linkDistance: 0 } }).graph.linkDistance,
    ).toBe(0.1);
    expect(mergeSettings({ graph: { gravity: -1 } }).graph.gravity).toBe(0);
  });

  it('falls back to the defaults when graph is not an object', () => {
    expect(mergeSettings({ graph: 'nope' }).graph).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
    expect(mergeSettings({ graph: null }).graph).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
  });

  it('does not disturb the other settings', () => {
    const merged = mergeSettings({
      themeId: 'custom',
      disabledPlugins: ['p1'],
      trash: { retentionDays: 7 },
      vault: { path: '/notes/vault' },
      appearance: { transparentBackground: true },
      editor: { livePreview: true },
      graph: { linkDistance: 1.5, gravity: 3 },
    });

    expect(merged.themeId).toBe('custom');
    expect(merged.disabledPlugins).toEqual(['p1']);
    expect(merged.trash).toEqual({ retentionDays: 7 });
    expect(merged.vault).toEqual({ path: '/notes/vault' });
    expect(merged.appearance.transparentBackground).toBe(true);
    expect(merged.editor.livePreview).toBe(true);
    expect(merged.graph).toEqual({ linkDistance: 1.5, gravity: 3 });
    expect(merged.fontSettings).toEqual(DEFAULT_SETTINGS.fontSettings);
    expect(merged.keymap).toEqual({});
  });
});
