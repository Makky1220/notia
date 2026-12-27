import { useEffect, useRef } from 'react';
import { KEYMAP_ACTIONS } from '#shared/keymap';
import { matchesCombo, parseCombo } from '#shared/keymap';

interface UseKeymapDispatcherOptions {
  bindings: Record<string, string>;
  actions: Record<string, () => void>;
  disabled?: boolean;
}

/**
 * Computed once per module load. Not strictly required to match the listener's
 * single registration, but kept outside the handler so it never re-evaluates
 * per keystroke.
 */
const PLATFORM: 'mac' | 'other' =
  typeof navigator !== 'undefined' &&
  navigator.platform?.toLowerCase().includes('mac')
    ? 'mac'
    : 'other';

/**
 * Single window-level keydown dispatcher (capture phase) that handles both
 * `app.*` and `editor.*` catalog actions. Capture is required so our handler
 * runs before CodeMirror's own contentDOM bubble handlers; intercepting with
 * `preventDefault` + `stopPropagation` prevents double application of e.g.
 * `mod+b` via the markdown keymap's `Mod-b`.
 */
export function useKeymapDispatcher({
  bindings,
  actions,
  disabled = false,
}: UseKeymapDispatcherOptions): void {
  const bindingsRef = useRef(bindings);
  const actionsRef = useRef(actions);
  const disabledRef = useRef(disabled);

  useEffect(() => {
    bindingsRef.current = bindings;
  }, [bindings]);

  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (disabledRef.current) return;
      if (event.defaultPrevented) return;

      // Capture-phase handler runs before React input handlers, so an input's
      // stopPropagation (e.g. the tag input clearing on Esc) cannot stop this.
      // Reserve Escape for the focused editable element itself.
      if (event.key === 'Escape') {
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            active.isContentEditable)
        ) {
          return;
        }
      }

      for (const action of KEYMAP_ACTIONS) {
        const combo = bindingsRef.current[action.id];
        if (!combo || !matchesCombo(event, combo, PLATFORM)) continue;

        // Context guard: a modifier-less combo must not hijack in-place text
        // editing. Strict modifier parity in matchesCombo already limits such
        // combos to unmodified events, so this only narrows the targets.
        const parsed = parseCombo(combo);
        const modifierLess = parsed
          ? !parsed.mod && !parsed.ctrl && !parsed.alt && !parsed.shift
          : false;
        if (modifierLess) {
          const active = document.activeElement;
          if (
            active instanceof HTMLElement &&
            (active.tagName === 'INPUT' ||
              active.tagName === 'TEXTAREA' ||
              active.isContentEditable)
          ) {
            return;
          }
        }

        actionsRef.current[action.id]?.();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, []);
}
