import { describe, expect, it } from 'vite-plus/test';

import { normalizeCombo, parseCombo } from './keymap.ts';
import {
  DEFAULT_KEYMAPS,
  KEYMAP_ACTION_IDS,
  KEYMAP_ACTIONS,
} from './keymap-catalog.ts';

describe('keymap action catalog', () => {
  it('has 18 actions: 9 app-scoped then 9 editor-scoped', () => {
    expect(KEYMAP_ACTIONS).toHaveLength(18);
    expect(KEYMAP_ACTIONS.slice(0, 9).every((a) => a.scope === 'app')).toBe(
      true,
    );
    expect(KEYMAP_ACTIONS.slice(9).every((a) => a.scope === 'editor')).toBe(
      true,
    );
  });

  it('has unique action ids', () => {
    const ids = KEYMAP_ACTIONS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('defines parseable, canonical default combos', () => {
    for (const action of KEYMAP_ACTIONS) {
      if (action.defaultCombo === '') continue;
      expect(parseCombo(action.defaultCombo)).not.toBeNull();
      expect(normalizeCombo(action.defaultCombo)).toBe(action.defaultCombo);
    }
  });

  it('maps DEFAULT_KEYMAPS to the full catalog with matching defaults', () => {
    const ids = KEYMAP_ACTIONS.map((a) => a.id);
    expect(Object.keys(DEFAULT_KEYMAPS)).toEqual(ids);
    for (const action of KEYMAP_ACTIONS) {
      expect(DEFAULT_KEYMAPS[action.id]).toBe(action.defaultCombo);
    }
  });

  it('exposes KEYMAP_ACTION_IDS as the catalog id set', () => {
    expect(new Set(KEYMAP_ACTION_IDS)).toEqual(
      new Set(KEYMAP_ACTIONS.map((a) => a.id)),
    );
    expect(KEYMAP_ACTION_IDS.has('app.search-notes')).toBe(true);
    expect(KEYMAP_ACTION_IDS.has('editor.bold')).toBe(true);
  });
});
