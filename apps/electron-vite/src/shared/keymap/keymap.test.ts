import { describe, expect, it } from 'vite-plus/test';

import { DEFAULT_KEYMAPS } from './keymap-catalog.ts';
import {
  comboFromEvent,
  formatCombo,
  matchesCombo,
  normalizeCombo,
  parseCombo,
  resolveKeymap,
} from './keymap.ts';

describe('parseCombo', () => {
  it('parses a canonical multi-modifier combo', () => {
    expect(parseCombo('mod+shift+b')).toEqual({
      mod: true,
      ctrl: false,
      alt: false,
      shift: true,
      key: 'b',
    });
  });

  it('accepts modifier aliases case-insensitively', () => {
    expect(parseCombo('meta+f')).toMatchObject({ mod: true, key: 'f' });
    expect(parseCombo('cmd+f')).toMatchObject({ mod: true, key: 'f' });
    expect(parseCombo('CONTROL+f')).toMatchObject({ ctrl: true, key: 'f' });
    expect(parseCombo('option+f')).toMatchObject({ alt: true, key: 'f' });
  });

  it('parses modifier-less combos', () => {
    expect(parseCombo('f5')).toEqual({
      mod: false,
      ctrl: false,
      alt: false,
      shift: false,
      key: 'f5',
    });
    expect(parseCombo('enter')).toMatchObject({ key: 'enter' });
    expect(parseCombo('a')).toMatchObject({ key: 'a' });
  });

  it('parses punctuation keys', () => {
    expect(parseCombo('mod+\\')).toMatchObject({ mod: true, key: '\\' });
    expect(parseCombo('mod+,')).toMatchObject({ mod: true, key: ',' });
  });

  it('accepts named keys case-insensitively', () => {
    expect(parseCombo('ESCAPE')).toMatchObject({ key: 'ESCAPE' });
  });

  it('rejects invalid input', () => {
    expect(parseCombo('foo+b')).toBeNull();
    expect(parseCombo('mod++')).toBeNull();
    expect(parseCombo('mod')).toBeNull();
    expect(parseCombo('')).toBeNull();
    expect(parseCombo(null)).toBeNull();
    expect(parseCombo(undefined)).toBeNull();
    expect(parseCombo('mod+é')).toBeNull();
  });
});

describe('normalizeCombo', () => {
  it('orders modifiers canonically', () => {
    expect(normalizeCombo('shift+mod+ctrl+alt+f')).toBe('mod+ctrl+alt+shift+f');
  });

  it('canonicalizes aliases and lowercases the key', () => {
    expect(normalizeCombo('meta+shift+F')).toBe('mod+shift+f');
  });

  it('preserves punctuation keys', () => {
    expect(normalizeCombo('mod+\\')).toBe('mod+\\');
    expect(normalizeCombo('mod+,')).toBe('mod+,');
  });

  it('lowercases named keys', () => {
    expect(normalizeCombo('ESCAPE')).toBe('escape');
  });

  it('returns null for unparseable input', () => {
    expect(normalizeCombo('foo+b')).toBeNull();
    expect(normalizeCombo('')).toBeNull();
    expect(normalizeCombo(null)).toBeNull();
  });
});

describe('formatCombo', () => {
  it('renders mac glyphs', () => {
    expect(formatCombo('mod+shift+f')).toBe('⌘⇧F');
    expect(formatCombo('mod+,')).toBe('⌘,');
  });

  it('renders non-mac text', () => {
    expect(formatCombo('mod+shift+f', { mac: false })).toBe('Cmd+Shift+F');
  });

  it('uppercases letters and keeps named keys as written', () => {
    expect(formatCombo('mod+b', { mac: false })).toBe('Cmd+B');
    expect(formatCombo('f5')).toBe('f5');
    expect(formatCombo('Enter')).toBe('Enter');
  });

  it('returns invalid input unchanged', () => {
    expect(formatCombo('not-a-combo')).toBe('not-a-combo');
  });
});

describe('matchesCombo', () => {
  it('resolves mod by platform', () => {
    expect(
      matchesCombo({ key: 'k', code: 'KeyK', metaKey: true }, 'mod+k', 'mac'),
    ).toBe(true);
    expect(
      matchesCombo({ key: 'k', code: 'KeyK', metaKey: true }, 'mod+k', 'other'),
    ).toBe(false);
    expect(
      matchesCombo({ key: 'k', code: 'KeyK', ctrlKey: true }, 'mod+k', 'other'),
    ).toBe(true);
    expect(
      matchesCombo({ key: 'k', code: 'KeyK', ctrlKey: true }, 'mod+k', 'mac'),
    ).toBe(false);
  });

  it('requires strict modifier parity', () => {
    expect(
      matchesCombo(
        { key: 'k', code: 'KeyK', ctrlKey: true, shiftKey: true },
        'mod+k',
        'other',
      ),
    ).toBe(false);
  });

  it('compares letter keys case-insensitively', () => {
    expect(
      matchesCombo({ key: 'K', code: 'KeyK', ctrlKey: true }, 'mod+k', 'other'),
    ).toBe(true);
  });

  it('matches named keys against the canonical vocabulary', () => {
    expect(
      matchesCombo({ key: 'ArrowUp', code: 'ArrowUp' }, 'arrowup', 'other'),
    ).toBe(true);
  });

  it('matches shifted digits via the physical code', () => {
    expect(
      matchesCombo(
        { key: '&', code: 'Digit7', shiftKey: true, ctrlKey: true },
        'mod+shift+7',
        'other',
      ),
    ).toBe(true);
    expect(
      matchesCombo(
        { key: '7', code: 'Digit7', ctrlKey: true },
        'mod+shift+7',
        'other',
      ),
    ).toBe(false);
  });

  it('matches punctuation via the physical code', () => {
    expect(
      matchesCombo(
        { key: '/', code: 'Slash', ctrlKey: true },
        'mod+/',
        'other',
      ),
    ).toBe(true);
  });
});

describe('resolveKeymap', () => {
  it('returns pure defaults for empty overrides', () => {
    expect(resolveKeymap({})).toEqual(DEFAULT_KEYMAPS);
    expect(Object.keys(resolveKeymap({}))).toEqual(
      Object.keys(DEFAULT_KEYMAPS),
    );
  });

  it('replaces a default with a valid override', () => {
    const resolved = resolveKeymap({ 'app.search-notes': 'ctrl+k' });
    expect(resolved['app.search-notes']).toBe('ctrl+k');
    expect(resolved['editor.bold']).toBe(DEFAULT_KEYMAPS['editor.bold']);
  });

  it('ignores overrides for unknown action ids', () => {
    expect(resolveKeymap({ 'bogus.action': 'mod+x' })).toEqual(DEFAULT_KEYMAPS);
  });

  it('ignores invalid (unparseable) overrides', () => {
    expect(resolveKeymap({ 'app.search-notes': 'not a combo' })).toEqual(
      DEFAULT_KEYMAPS,
    );
  });

  it('does not mutate the input object', () => {
    const input = { 'app.search-notes': 'ctrl+k' };
    const snapshot = { ...input };
    resolveKeymap(input);
    expect(input).toEqual(snapshot);
  });
});

describe('comboFromEvent', () => {
  it('ignores pure modifier presses (recording keeps waiting)', () => {
    expect(
      comboFromEvent({ key: 'Meta', metaKey: true, code: 'MetaLeft' }, 'mac'),
    ).toBeNull();
    expect(
      comboFromEvent({ key: 'Control', ctrlKey: true }, 'other'),
    ).toBeNull();
    expect(comboFromEvent({ key: 'Shift' }, 'other')).toBeNull();
  });

  it('ignores Meta on non-mac platforms', () => {
    expect(
      comboFromEvent({ key: 'k', code: 'KeyK', metaKey: true }, 'other'),
    ).toBeNull();
  });

  it('maps meta to mod on mac', () => {
    expect(
      comboFromEvent({ key: 'k', code: 'KeyK', metaKey: true }, 'mac'),
    ).toBe('mod+k');
  });

  it('maps ctrl to mod on other platforms', () => {
    expect(
      comboFromEvent({ key: 'k', code: 'KeyK', ctrlKey: true }, 'other'),
    ).toBe('mod+k');
    expect(
      comboFromEvent(
        { key: 'k', code: 'KeyK', ctrlKey: true, shiftKey: true },
        'other',
      ),
    ).toBe('mod+shift+k');
  });

  it('derives shifted digits from the physical code', () => {
    expect(
      comboFromEvent({ key: '*', code: 'Digit8', shiftKey: true }, 'other'),
    ).toBe('shift+8');
  });

  it('derives the named space key', () => {
    expect(comboFromEvent({ key: ' ', code: 'Space' }, 'other')).toBe('space');
  });
});
