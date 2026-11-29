import { describe, expect, it } from 'vite-plus/test';

import type { Command } from './CommandPalette';
import { filterCommands } from './command-palette';

const commands: Command[] = [
  { id: 'app.new-note', label: 'New blank note' },
  { id: 'app.new-note-from-template', label: 'New note from template' },
  { id: 'app.save-note', label: 'Save note' },
  { id: 'app.search-notes', label: 'Search notes' },
  { id: 'app.toggle-sidebar', label: 'Toggle sidebar' },
  { id: 'app.open-settings', label: 'Open settings' },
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
    expect(filterCommands(commands, 'new note').map((c) => c.id)).toEqual([
      'app.new-note-from-template',
    ]);
  });

  it('returns empty array when nothing matches', () => {
    expect(filterCommands(commands, 'zzz')).toEqual([]);
  });
});
