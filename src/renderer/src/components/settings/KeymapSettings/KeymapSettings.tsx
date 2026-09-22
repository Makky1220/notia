import { useEffect, useMemo, useRef, useState } from 'react';

import { DEFAULT_KEYMAPS, KEYMAP_ACTIONS } from '#shared/keymap-catalog';
import {
  comboFromEvent,
  formatCombo,
  parseCombo,
  resolveKeymap,
} from '#shared/keymap';
import { Button } from '../../ui/Button';

interface Props {
  /** Persisted keymap overrides (action id → canonical combo). */
  overrides: Record<string, string>;
  /** Called with the next overrides record whenever a binding changes. */
  onChange: (next: Record<string, string>) => void;
  /** Reports whether a key capture is in progress (used to disable dispatch). */
  onCaptureChange?: (capturing: boolean) => void;
}

/** Same platform detection as `useKeymapDispatcher`. */
const IS_MAC =
  typeof navigator !== 'undefined' &&
  navigator.platform?.toLowerCase().includes('mac');

/** Pure modifier `event.key` values — recording waits for the real key. */
const MODIFIER_EVENT_KEYS: ReadonlySet<string> = new Set([
  'shift',
  'control',
  'alt',
  'meta',
  'os',
  'capslock',
  'altgraph',
  'fn',
  'fnlock',
  'printscreen',
  'scrolllock',
  'numlock',
]);

const GROUPS: { title: string; scope: 'app' | 'editor' }[] = [
  { title: 'Application shortcuts', scope: 'app' },
  { title: 'Editor shortcuts', scope: 'editor' },
];

export const KeymapSettings = ({
  overrides,
  onChange,
  onCaptureChange,
}: Props) => {
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  // Keep capture-time reads fresh without re-registering the listener on
  // every override change.
  const overridesRef = useRef(overrides);
  const onChangeRef = useRef(onChange);
  const onCaptureChangeRef = useRef(onCaptureChange);
  useEffect(() => {
    overridesRef.current = overrides;
  });
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    onCaptureChangeRef.current = onCaptureChange;
  });

  const effective = useMemo(() => resolveKeymap(overrides), [overrides]);

  useEffect(() => {
    if (recordingId === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === 'Escape') {
        setRecordingId(null);
        setError(null);
        setWarning(null);
        return;
      }

      if (event.key === 'Backspace' || event.key === 'Delete') {
        const next = { ...overridesRef.current };
        delete next[recordingId];
        onChangeRef.current(next);
        setRecordingId(null);
        setError(null);
        setWarning(null);
        return;
      }

      const combo = comboFromEvent(event, IS_MAC ? 'mac' : 'other');
      if (combo === null) {
        if (
          typeof event.key === 'string' &&
          MODIFIER_EVENT_KEYS.has(event.key.toLowerCase())
        ) {
          // Pure modifier press — keep waiting for the real key.
          return;
        }
        setError('That combination cannot be recorded.');
        return;
      }

      const next = { ...overridesRef.current, [recordingId]: combo };
      const eff = resolveKeymap(next);
      const duplicate = KEYMAP_ACTIONS.find(
        (action) => action.id !== recordingId && eff[action.id] === combo,
      );
      if (duplicate) {
        setError(
          `${formatCombo(combo, { mac: IS_MAC })} is already assigned to “${duplicate.label}”`,
        );
        // Keep recording so the user can try again or press Esc.
        return;
      }

      const parsed = parseCombo(combo);
      const modifierLess = parsed
        ? !parsed.mod && !parsed.ctrl && !parsed.alt && !parsed.shift
        : false;
      if (modifierLess) {
        setWarning(
          `Note: “${formatCombo(combo, { mac: IS_MAC })}” has no modifier — it may be hard to trigger.`,
        );
      }

      if (combo === DEFAULT_KEYMAPS[recordingId]) {
        // Recording back the default keeps settings.json minimal.
        delete next[recordingId];
      }
      onChangeRef.current(next);
      setRecordingId(null);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [recordingId]);

  useEffect(() => {
    onCaptureChangeRef.current?.(recordingId !== null);
  }, [recordingId]);

  // The settings modal unmounts children when closed; make sure the capture
  // signal never sticks to `true`.
  useEffect(() => {
    return () => {
      onCaptureChangeRef.current?.(false);
    };
  }, []);

  const startRecording = (id: string) => {
    setRecordingId(id);
    setError(null);
    setWarning(null);
  };

  const resetAction = (id: string) => {
    const next = { ...overrides };
    delete next[id];
    onChange(next);
  };

  return (
    <div>
      {GROUPS.map((group) => (
        <div key={group.scope}>
          <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
            {group.title}
          </p>
          <div className="flex flex-col gap-1.5">
            {KEYMAP_ACTIONS.filter((action) => action.scope === group.scope).map(
              (action) => {
                const recording = recordingId === action.id;
                const isCustom = action.id in overrides;
                return (
                  <div
                    key={action.id}
                    className={`flex items-center gap-2 rounded-md border px-3 py-2 ${
                      recording
                        ? 'border-app-accent bg-app-selection'
                        : 'border-app-border bg-app-surface'
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-app-text-primary">
                      {action.label}
                    </span>
                    {recording && (
                      <span className="shrink-0 text-xs text-app-text-secondary">
                        Press a key… (Esc to cancel, Backspace to reset)
                      </span>
                    )}
                    {!recording && isCustom && (
                      <span className="shrink-0 rounded bg-app-hover-strong px-1.5 py-0.5 text-[10px] text-app-text-secondary">
                        custom
                      </span>
                    )}
                    <span className="shrink-0 rounded border border-app-border-strong bg-app-surface px-1.5 py-0.5 font-mono text-xs text-app-text-secondary">
                      {formatCombo(effective[action.id], { mac: IS_MAC })}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => startRecording(action.id)}
                    >
                      Change
                    </Button>
                    {isCustom && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => resetAction(action.id)}
                      >
                        Reset
                      </Button>
                    )}
                  </div>
                );
              },
            )}
          </div>
        </div>
      ))}

      {error && <p className="mt-3 text-xs text-app-danger">{error}</p>}
      {warning && (
        <p className="mt-3 text-xs text-app-text-secondary">{warning}</p>
      )}

      <Button
        size="md"
        variant="secondary"
        className="mt-4"
        onClick={() => onChange({})}
      >
        Reset all
      </Button>
    </div>
  );
};
