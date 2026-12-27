import { useEffect, useMemo, useRef, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { userEvent } from 'vite-plus/test/browser';

import { useKeymapDispatcher } from './useKeymapDispatcher';
import { DEFAULT_KEYMAPS, KEYMAP_ACTIONS } from '#shared/keymap';

/**
 * Local harness: renders an input + a "fired" readout and wires the catalog
 * actions through `useKeymapDispatcher`. The wrapper records the fired action
 * id and forwards to the story-provided spies.
 */
function Harness({
  bindings,
  actions,
  disabled,
}: {
  bindings: Record<string, string>;
  actions: Record<string, () => void>;
  disabled?: boolean;
}) {
  const [fired, setFired] = useState<string | null>(null);
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  const wrapped = useMemo(() => {
    const map: Record<string, () => void> = {};
    for (const action of KEYMAP_ACTIONS) {
      map[action.id] = () => {
        setFired(action.id);
        actionsRef.current[action.id]?.();
      };
    }
    return map;
  }, []);

  useKeymapDispatcher({ bindings, actions: wrapped, disabled });

  return (
    <div className="p-6">
      <input data-testid="input" aria-label="test input" />
      <div data-testid="fired">{fired ?? 'none'}</div>
    </div>
  );
}

const meta = {
  title: 'Hooks/useKeymapDispatcher',
  component: Harness,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof Harness>;

export default meta;

type Story = StoryObj<typeof meta>;

// Headless Chromium on this machine reports a macOS platform, so the
// dispatcher resolves `mod` → metaKey. Use the same platform check to pick
// the deterministic modifier for dispatched events.
const IS_MAC = navigator.platform?.toLowerCase().includes('mac') ?? false;
const MOD_KEY = IS_MAC ? { metaKey: true } : { ctrlKey: true };

/** Dispatch a physical-key keydown directly on window (code path exercised). */
function dispatchKey(
  key: string,
  code: string,
  init: KeyboardEventInit = {},
): void {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key, code, cancelable: true, ...init }),
  );
}

const waitABit = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

export const AppActionFires: Story = {
  args: {
    bindings: DEFAULT_KEYMAPS,
    actions: {},
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // mod+f → app.search-notes
    dispatchKey('f', 'KeyF', MOD_KEY);
    await waitFor(async () => {
      await expect(canvas.getByTestId('fired').textContent).toContain(
        'app.search-notes',
      );
    });
  },
};

export const EditorActionFires: Story = {
  args: {
    bindings: DEFAULT_KEYMAPS,
    actions: { 'editor.insert-link': fn() },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    // mod+k → editor.insert-link
    dispatchKey('k', 'KeyK', MOD_KEY);
    await waitFor(async () => {
      await expect(canvas.getByTestId('fired').textContent).toContain(
        'editor.insert-link',
      );
    });
    await expect(args.actions['editor.insert-link'] as any).toHaveBeenCalled();
  },
};

export const ModifierlessGuardSkipsInput: Story = {
  args: {
    bindings: { 'app.save-note': 'f5' },
    actions: { 'app.save-note': fn() },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Focus the input: a modifier-less combo must not hijack typing.
    await userEvent.click(canvas.getByTestId('input'));
    dispatchKey('F5', 'F5');
    await waitABit();
    await expect(canvas.getByTestId('fired').textContent).toBe('none');
    await expect(args.actions['app.save-note'] as any).not.toHaveBeenCalled();

    // Blur the input (click a non-focusable div) — now the combo fires.
    await userEvent.click(canvas.getByTestId('fired'));
    dispatchKey('F5', 'F5');
    await waitFor(async () => {
      await expect(canvas.getByTestId('fired').textContent).toContain(
        'app.save-note',
      );
    });
    await expect(args.actions['app.save-note'] as any).toHaveBeenCalled();
  },
};

export const EscapeGuardSkipsInput: Story = {
  args: {
    bindings: { ...DEFAULT_KEYMAPS, 'app.command-palette': 'mod+escape' },
    actions: { 'app.command-palette': fn() },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Capture-phase global shortcut must not steal Escape from a focused
    // input (even with a modifier bound).
    await userEvent.click(canvas.getByTestId('input'));
    dispatchKey('Escape', 'Escape', MOD_KEY);
    await waitABit();
    await expect(canvas.getByTestId('fired').textContent).toBe('none');
    await expect(
      args.actions['app.command-palette'] as any,
    ).not.toHaveBeenCalled();

    // Blurred: the binding fires normally.
    await userEvent.click(canvas.getByTestId('fired'));
    dispatchKey('Escape', 'Escape', MOD_KEY);
    await waitFor(async () => {
      await expect(canvas.getByTestId('fired').textContent).toContain(
        'app.command-palette',
      );
    });
    await expect(args.actions['app.command-palette'] as any).toHaveBeenCalled();
  },
};

export const DisabledSkips: Story = {
  args: {
    bindings: DEFAULT_KEYMAPS,
    actions: {},
    disabled: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    dispatchKey('f', 'KeyF', MOD_KEY);
    await waitABit();
    await expect(canvas.getByTestId('fired').textContent).toBe('none');
  },
};
