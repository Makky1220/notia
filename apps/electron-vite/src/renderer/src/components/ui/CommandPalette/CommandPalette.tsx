import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '../Button';
import { filterCommands, moveSelection } from './command-palette';

export interface Command {
  /** Stable command identifier. */
  id: string;
  /** Human-readable label shown in the list. */
  label: string;
  /** Supplementary description shown below the label. */
  description?: string;
  /** Normalized shortcut string (e.g. "mod+p"). undefined when unassigned. */
  keybinding?: string;
  /** When true, focus is not restored to the pre-palette element after this
   *  command is chosen (the command itself moves focus elsewhere). */
  skipFocusRestore?: boolean;
}

export interface CommandPaletteProps {
  /** Whether the modal is open. */
  isOpen: boolean;
  /** Close callback. */
  onClose: () => void;
  /** Commands to display. */
  commands: Command[];
  /** Callback fired when a command is selected. Parent closes the palette after handling. */
  onSelect: (command: Command) => void;
  /** Focus request to focus the input when the modal opens. */
  focusRequest?: number;
}

const EMPTY_STATE_LABEL = 'No commands found';

export function CommandPalette({
  isOpen,
  onClose,
  commands,
  onSelect,
  focusRequest,
}: CommandPaletteProps) {
  const [filter, setFilter] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);
  // モーダルを開く直前にフォーカスされていた要素。閉じたときに復帰する。
  const lastFocusedElementRef = useRef<HTMLElement | null>(null);

  // Filtered commands. Each field is matched independently (case-insensitive).
  const filteredCommands = useMemo(
    () => filterCommands(commands, filter),
    [commands, filter],
  );

  // When the modal opens, save the previously focused element, reset
  // filter/selection and focus the input.
  useEffect(() => {
    if (!isOpen) return;
    lastFocusedElementRef.current =
      document.activeElement as HTMLElement | null;
    setFilter('');
    setSelectedIndex(0);
    // Focus the filter input on the next tick.
    setTimeout(() => {
      filterInputRef.current?.focus();
    }, 0);
  }, [isOpen, focusRequest]);

  // Close the palette and restore focus to the element that was focused before
  // it opened.
  const handleClose = useCallback(() => {
    onClose();
    const el = lastFocusedElementRef.current;
    if (el && document.body.contains(el)) {
      setTimeout(() => {
        el.focus();
      }, 0);
    }
    lastFocusedElementRef.current = null;
  }, [onClose]);

  // Select a command: run the handler, then restore focus. Used by both Enter
  // and click so focus always returns after a command is chosen.
  //
  // Commands with `skipFocusRestore` (for example `app.search-notes`, which
  // moves focus to the search input itself) skip focus restoration so their
  // own focus move is not cancelled.
  const handleSelect = useCallback(
    (command: Command) => {
      onSelect(command);
      if (command.skipFocusRestore) {
        lastFocusedElementRef.current = null;
        return;
      }
      const el = lastFocusedElementRef.current;
      if (el && document.body.contains(el)) {
        setTimeout(() => {
          el.focus();
        }, 0);
      }
      lastFocusedElementRef.current = null;
    },
    [onSelect],
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) return;

      // Ignore navigation/confirmation keys while composing (IME conversion)
      // so confirming Japanese input does not accidentally move selection or
      // execute a command. Avoid `preventDefault` so IME candidate selection
      // is not suppressed.
      if ((e.nativeEvent as KeyboardEvent).isComposing) {
        if (
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'Enter' ||
          e.key === 'Escape'
        ) {
          return;
        }
      }

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          handleClose();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) =>
            moveSelection(prev, filteredCommands.length, 'ArrowDown'),
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) =>
            moveSelection(prev, filteredCommands.length, 'ArrowUp'),
          );
          break;
        case 'Enter':
          e.preventDefault();
          const selected = filteredCommands[selectedIndex];
          if (selected) handleSelect(selected);
          break;
        case 'Tab':
          e.preventDefault();
          // Focus trap: cycle focus between the close button and the filter
          // input within the modal.
          const focusable = Array.from(
            listRef.current?.parentElement?.querySelectorAll<HTMLElement>(
              'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
            ) ?? [],
          ).filter((el) => el.offsetParent !== null);
          if (focusable.length === 0) break;
          const active = document.activeElement as HTMLElement | null;
          const currentIndex = active ? focusable.indexOf(active) : -1;
          const nextIndex = e.shiftKey
            ? currentIndex <= 0
              ? focusable.length - 1
              : currentIndex - 1
            : currentIndex >= focusable.length - 1
              ? 0
              : currentIndex + 1;
          focusable[nextIndex]?.focus();
          break;
        default:
          break;
      }
    },
    [
      isOpen,
      filteredCommands,
      selectedIndex,
      handleClose,
      handleSelect,
      onSelect,
    ],
  );

  // Scroll the list to the selected item.
  useEffect(() => {
    if (!listRef.current) return;
    const selected = listRef.current.querySelector('[data-selected="true"]');
    if (selected) {
      selected.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, filteredCommands]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="w-[min(560px,92vw)] max-h-[80vh] rounded-xl border border-app-border bg-app-window shadow-[var(--app-shadow-lg)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="text-base font-semibold text-app-text-primary">
            Command palette
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            aria-label="Close"
            className="text-app-text-secondary hover:text-app-text-primary"
          >
            ✕
          </Button>
        </div>

        {/* Filter input */}
        <div className="border-b border-app-border px-3 py-2">
          <input
            ref={filterInputRef}
            type="text"
            placeholder="Search commands…"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setSelectedIndex(0);
            }}
            className="w-full rounded-md border border-app-border bg-app-bg-secondary px-3 py-2 text-sm text-app-text-primary placeholder:text-app-text-muted focus:outline-none focus:ring-1 focus:ring-app-accent"
            aria-label="Command search"
          />
        </div>

        {/* Command list */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto p-2"
          role="listbox"
          aria-label="Command list"
        >
          {filteredCommands.length === 0 && (
            <div className="flex items-center justify-center h-full text-app-text-muted text-sm">
              {EMPTY_STATE_LABEL}
            </div>
          )}
          {filteredCommands.map((command, index) => (
            <div
              key={command.id}
              role="option"
              aria-selected={index === selectedIndex}
              data-selected={index === selectedIndex}
              onClick={() => handleSelect(command)}
              onMouseEnter={() => setSelectedIndex(index)}
              className={`relative flex items-start gap-3 rounded-lg p-3 transition-colors ${
                index === selectedIndex
                  ? 'bg-app-accent/10 border border-app-accent/30'
                  : 'hover:bg-app-bg-secondary'
              }`}
              tabIndex={-1}
            >
              {/* Selection indicator */}
              <div
                className={`flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center ${
                  index === selectedIndex
                    ? 'border-app-accent bg-app-accent/20 text-app-accent'
                    : 'border-app-border text-transparent'
                }`}
              >
                {index === selectedIndex && '✓'}
              </div>

              {/* Command content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium truncate text-app-text-primary">
                    {command.label}
                  </span>
                  {command.keybinding && (
                    <kbd className="px-1.5 py-0.5 rounded bg-app-bg-secondary border border-app-border font-mono text-xs text-app-text-muted">
                      {command.keybinding}
                    </kbd>
                  )}
                </div>
                {command.description && (
                  <div className="mt-0.5 text-sm text-app-text-secondary line-clamp-2">
                    {command.description}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="border-t border-app-border px-4 py-2 flex items-center justify-between text-xs text-app-text-muted">
          <span>
            {filteredCommands.length} of {commands.length} commands
          </span>
          <kbd className="px-1.5 py-0.5 rounded bg-app-bg-secondary border border-app-border font-mono">
            Esc
          </kbd>{' '}
          Cancel
        </div>
      </div>
    </div>
  );
}
