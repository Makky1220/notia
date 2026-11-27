import { type Command } from './CommandPalette';

export function filterCommands(commands: Command[], filter: string): Command[] {
  const q = filter.trim().toLowerCase();
  if (!q) return commands;
  return commands.filter((c) => c.label.toLowerCase().includes(q));
}
