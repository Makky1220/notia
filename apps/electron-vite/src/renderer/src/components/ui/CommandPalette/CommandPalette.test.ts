import { describe, expect, it } from 'vite-plus/test';

import type { Command } from './CommandPalette';
import { filterCommands, moveSelection } from './command-palette';

const commands: Command[] = [
  {
    id: 'app.new-note',
    label: 'New blank note',
    description: 'Create a new empty note',
    keybinding: '',
  },
  {
    id: 'app.new-note-from-template',
    label: 'New note from template',
    description: 'Create a note from a template',
    keybinding: 'mod+n',
  },
  {
    id: 'app.save-note',
    label: 'Save note',
    description: 'Save the currently open note',
    keybinding: 'mod+s',
  },
  {
    id: 'app.search-notes',
    label: 'Search notes',
    description: 'Search notes in the vault',
    keybinding: 'mod+f',
  },
  {
    id: 'app.toggle-sidebar',
    label: 'Toggle sidebar',
    description: 'Show or hide the sidebar',
    keybinding: 'mod+\\',
  },
  {
    id: 'app.open-settings',
    label: 'Open settings',
    description: 'Open the settings modal',
    keybinding: 'mod+,',
  },
];

describe('filterCommands', () => {
  it('returns all commands when filter is empty', () => {
    expect(filterCommands(commands, '')).toHaveLength(commands.length);
  });

  it('filters by label case-insensitively', () => {
    expect(filterCommands(commands, 'NEW').map((c) => c.id)).toEqual([
      'app.new-note',
      'app.new-note-from-template',
    ]);
    // 'new note' is a substring of 'New note from template' but not of
    // 'New blank note' ('new blank note' does not contain 'new note').
    expect(filterCommands(commands, 'new note').map((c) => c.id)).toEqual([
      'app.new-note-from-template',
    ]);
  });

  it('filters by description', () => {
    expect(filterCommands(commands, 'vault').map((c) => c.id)).toEqual([
      'app.search-notes',
    ]);
  });

  it('filters by keybinding', () => {
    expect(filterCommands(commands, 'mod+s').map((c) => c.id)).toEqual([
      'app.save-note',
    ]);
  });

  it('returns empty array when nothing matches', () => {
    expect(filterCommands(commands, 'zzz')).toEqual([]);
  });
});

describe('moveSelection', () => {
  it('moves down and clamps at the last index', () => {
    expect(moveSelection(0, 3, 'ArrowDown')).toBe(1);
    expect(moveSelection(2, 3, 'ArrowDown')).toBe(2);
  });

  it('moves up and clamps at the first index', () => {
    expect(moveSelection(2, 3, 'ArrowUp')).toBe(1);
    expect(moveSelection(0, 3, 'ArrowUp')).toBe(0);
  });

  it('leaves index unchanged for other keys', () => {
    expect(moveSelection(1, 3, 'Enter')).toBe(1);
    expect(moveSelection(1, 3, 'Escape')).toBe(1);
  });

  it('returns 0 for an empty list', () => {
    expect(moveSelection(0, 0, 'ArrowDown')).toBe(0);
  });
});
