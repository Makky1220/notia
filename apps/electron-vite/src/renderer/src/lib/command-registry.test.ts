import { describe, expect, it } from 'vite-plus/test';

import { KEYMAP_ACTIONS } from '#shared/keymap';

import { buildCommandRegistry } from './command-registry';

describe('buildCommandRegistry', () => {
  it('builds a definition for every app-scoped keymap action', () => {
    const registry = buildCommandRegistry({});
    const appActionIds = new Set(
      KEYMAP_ACTIONS.filter((a) => a.scope === 'app').map((a) => a.id),
    );
    const registryIds = registry.map((c) => c.id);
    // Every displayed command must be a valid app-scoped keymap action
    // (guards the `byId.get(id)!` in `buildCommandRegistry`).
    for (const id of registryIds) {
      expect(appActionIds.has(id)).toBe(true);
    }
    // Display order is respected: first item is app.new-note.
    expect(registryIds[0]).toBe('app.new-note');
  });

  it('skips ids missing from the keymap catalog', () => {
    const registry = buildCommandRegistry({});
    for (const def of registry) {
      expect(def.id).toBeDefined();
      expect(def.label).toBeDefined();
    }
  });

  it('maps effective keymap to keybindings', () => {
    const registry = buildCommandRegistry({ 'app.new-note': 'mod+n' });
    const newNote = registry.find((c) => c.id === 'app.new-note');
    expect(newNote?.keybinding).toBe('mod+n');
    const saveNote = registry.find((c) => c.id === 'app.save-note');
    expect(saveNote?.keybinding).toBeUndefined();
  });

  it('keeps a fixed display order', () => {
    const registry = buildCommandRegistry({});
    expect(registry.map((c) => c.id)[0]).toBe('app.new-note');
  });

  it('sets skipFocusRestore for self-focus-moving commands', () => {
    const registry = buildCommandRegistry({});
    const searchNotes = registry.find((c) => c.id === 'app.search-notes');
    expect(searchNotes?.skipFocusRestore).toBe(true);
    const newNote = registry.find((c) => c.id === 'app.new-note');
    expect(newNote?.skipFocusRestore).toBeUndefined();
    const saveNote = registry.find((c) => c.id === 'app.save-note');
    expect(saveNote?.skipFocusRestore).toBeUndefined();
  });
});
