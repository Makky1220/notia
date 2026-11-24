import { type Command } from './CommandPalette';

/** Filter commands by the filter string (substring match, case-insensitive). */
export function filterCommands(commands: Command[], filter: string): Command[] {
  const q = filter.toLowerCase();
  return commands.filter((command) =>
    [command.label, command.description, command.keybinding]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}

/** Compute the next selected index for keyboard navigation (clamped at bounds). */
export function moveSelection(
  current: number,
  length: number,
  key: string,
): number {
  if (length === 0) return 0;
  if (key === 'ArrowDown') return Math.min(current + 1, length - 1);
  if (key === 'ArrowUp') return Math.max(current - 1, 0);
  return current;
}
