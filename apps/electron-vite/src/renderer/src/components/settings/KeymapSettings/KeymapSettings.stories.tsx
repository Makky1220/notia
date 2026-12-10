import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { userEvent } from 'vite-plus/test/browser';

import { KeymapSettings } from './KeymapSettings';

/**
 * KeymapSettings is a controlled component (overrides come from props) but the
 * stories drive it from the initial args only. This tiny harness keeps the
 * overrides in local state and mirrors every onChange back into the DOM, so
 * post-capture re-renders (custom badge appearing, Reset disappearing) are
 * visible to the assertions — updateArgs is not available in the vitest runner.
 */
function KeymapSettingsHarness({
  overrides: initialOverrides,
  onChange,
  onCaptureChange,
}: {
  overrides: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onCaptureChange?: (capturing: boolean) => void;
}) {
  const [overrides, setOverrides] = useState(initialOverrides);
  const handleChange = (next: Record<string, string>) => {
    setOverrides(next);
    onChange(next);
  };
  return (
    <KeymapSettings
      overrides={overrides}
      onChange={handleChange}
      onCaptureChange={onCaptureChange}
    />
  );
}

const meta = {
  title: 'Components/settings/KeymapSettings',
  component: KeymapSettingsHarness,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="max-w-2xl bg-app-bg p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof KeymapSettingsHarness>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Stories run in Chromium on this machine (macOS), so IS_MAC is true and the
 * capture path resolves `ctrlKey` → `ctrl+…` combos (comboFromEvent maps
 * `metaKey → mod` on mac, so holding Control records an explicit `ctrl`
 * modifier — the stored override string is `ctrl+k`, not `mod+k`).
 *
 * Row order follows KEYMAP_ACTIONS catalog order: 8 `app` rows first, then 9
 * `editor` rows. `app.search-notes` is row 0, `app.new-note` row 1,
 * `app.view-editor` row 5.
 */

export const Default: Story = {
  args: {
    overrides: {},
    onChange: fn(),
    onCaptureChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    const changeButtons = canvas.getAllByRole('button', { name: 'Change' });
    await expect(changeButtons).toHaveLength(17);
    // No overrides → no per-row Reset buttons, no custom badges.
    await expect(canvas.queryByRole('button', { name: 'Reset' })).toBeNull();
    await expect(canvas.queryByText('custom')).toBeNull();
    await expect(
      canvas.getByRole('button', { name: 'Reset all' }),
    ).toBeTruthy();

    // First catalog row is app.search-notes.
    await userEvent.click(changeButtons[0]);
    await userEvent.keyboard('{Control>}k{/Control}');

    await waitFor(async () => {
      await expect(canvas.getByText('custom')).toBeTruthy();
    });
    await waitFor(async () => {
      await expect(args.onChange).toHaveBeenCalledWith({
        'app.search-notes': 'ctrl+k',
      });
    });
    // Capture signal: a true call (recording started) precedes the final
    // false call (recording stopped) — the mount effect already emitted false.
    await expect(args.onCaptureChange).toHaveBeenCalledWith(true);
    await expect(args.onCaptureChange).toHaveBeenLastCalledWith(false);
  },
};

export const DuplicateBlocked: Story = {
  args: {
    overrides: { 'app.search-notes': 'ctrl+k' },
    onChange: fn(),
    onCaptureChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const changeButtons = canvas.getAllByRole('button', { name: 'Change' });

    // Second catalog row is app.new-note.
    await userEvent.click(changeButtons[1]);
    await userEvent.keyboard('{Control>}k{/Control}');

    await waitFor(async () => {
      await expect(canvas.getByText(/already assigned/)).toBeTruthy();
    });
    await expect(args.onChange).not.toHaveBeenCalled();
  },
};

export const ModifierlessWarning: Story = {
  args: {
    overrides: {},
    onChange: fn(),
    onCaptureChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const changeButtons = canvas.getAllByRole('button', { name: 'Change' });

    // Sixth catalog row is app.view-editor (default mod+1).
    await userEvent.click(changeButtons[5]);
    await userEvent.keyboard('{F5}');

    await waitFor(async () => {
      await expect(args.onChange).toHaveBeenCalledWith({
        'app.view-editor': 'f5',
      });
    });
    await waitFor(async () => {
      await expect(canvas.getByText(/no modifier/)).toBeTruthy();
    });
  },
};

export const EscapeCancels: Story = {
  args: {
    overrides: {},
    onChange: fn(),
    onCaptureChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const changeButtons = canvas.getAllByRole('button', { name: 'Change' });

    await userEvent.click(changeButtons[0]);
    await waitFor(async () => {
      await expect(canvas.getByText(/Press a key…/)).toBeTruthy();
    });

    await userEvent.keyboard('{Escape}');

    await waitFor(async () => {
      await expect(canvas.queryByText(/Press a key…/)).toBeNull();
    });
    await expect(args.onChange).not.toHaveBeenCalled();
  },
};

export const BackspaceResets: Story = {
  args: {
    overrides: { 'app.view-editor': 'f5' },
    onChange: fn(),
    onCaptureChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // The overridden row has a per-row Reset button (exact name ≠ "Reset all").
    await expect(canvas.getAllByRole('button', { name: 'Reset' })).toHaveLength(
      1,
    );
    const changeButtons = canvas.getAllByRole('button', { name: 'Change' });

    await userEvent.click(changeButtons[5]); // app.view-editor row
    await userEvent.keyboard('{Backspace}');

    await waitFor(async () => {
      await expect(args.onChange).toHaveBeenCalledWith({});
    });
    // The removed override no longer shows Reset or the custom badge.
    await waitFor(async () => {
      await expect(canvas.queryByRole('button', { name: 'Reset' })).toBeNull();
    });
    await expect(canvas.queryByText('custom')).toBeNull();
  },
};

export const ResetAll: Story = {
  args: {
    overrides: { 'app.view-editor': 'f5', 'editor.bold': 'ctrl+b' },
    onChange: fn(),
    onCaptureChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole('button', { name: 'Reset all' }));

    await waitFor(async () => {
      await expect(args.onChange).toHaveBeenCalledWith({});
    });
  },
};
