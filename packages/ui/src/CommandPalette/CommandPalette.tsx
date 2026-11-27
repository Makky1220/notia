import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { filterCommands } from './command-palette';

export interface Command {
  id: string;
  label: string;
  shortcut?: string;
}

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: Command[];
  onSelect: (command: Command | null) => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  commands,
  onSelect,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(
    () => filterCommands(commands, query),
    [commands, query],
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !containerRef.current) return;
    const items =
      containerRef.current.querySelectorAll<HTMLElement>('[role="option"]');
    if (items[selectedIndex]) {
      items[selectedIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, filtered, selectedIndex]);

  const handleKeydown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((i) => (i + 1) % filtered.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const selected = filtered[selectedIndex];
        onSelect(selected ?? null);
        return;
      }
    },
    [isOpen, filtered, selectedIndex, onClose, onSelect],
  );

  const handleQueryChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(event.target.value);
      setSelectedIndex(0);
    },
    [],
  );

  if (!isOpen) return null;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => {
        if (e.target === containerRef.current) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-app-border-strong bg-app-window p-6 shadow-[var(--app-shadow-lg)]">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleQueryChange}
          onKeyDown={handleKeydown}
          autoFocus
          className="w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 text-sm text-app-text-primary transition-colors outline-none focus:border-app-accent"
          placeholder="Search commands"
        />
        <ul
          role="listbox"
          className="mt-3 max-h-60 overflow-y-auto rounded-md border border-app-border-strong bg-app-surface"
        >
          {filtered.map((command, index) => {
            const isSelected = index === selectedIndex;
            return (
              <li
                key={command.id}
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelect(command)}
                className={`px-3 py-2 text-sm cursor-pointer ${isSelected ? 'bg-app-accent text-app-accent-fg' : 'text-app-text-primary hover:bg-app-surface-hover'}`}
              >
                {command.label}
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 && (
          <p className="mt-3 text-xs text-app-text-muted">No commands found</p>
        )}
      </div>
    </div>
  );
}
