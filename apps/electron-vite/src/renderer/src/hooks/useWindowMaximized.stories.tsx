import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';

import type { WindowControlsApi } from '#shared/window-controls';
import { useWindowMaximized } from './useWindowMaximized';

function createHarnessState() {
  let resolveInitial!: (value: boolean) => void;
  const initial = new Promise<boolean>((resolve) => {
    resolveInitial = resolve;
  });
  const listeners = new Set<(maximized: boolean) => void>();
  const controls: WindowControlsApi = {
    minimize: async () => {},
    toggleMaximize: async () => false,
    close: async () => {},
    isMaximized: () => initial,
    onMaximizedChange: (callback) => {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
  };
  return {
    controls,
    emit: (maximized: boolean) => {
      for (const listener of listeners) listener(maximized);
    },
    resolveInitial: (value: boolean) => resolveInitial(value),
  };
}

function Harness() {
  const [harness] = useState(createHarnessState);
  const isMaximized = useWindowMaximized(harness.controls);

  return (
    <div className="flex items-center gap-2 p-6">
      <button type="button" onClick={() => harness.emit(true)}>
        emit-maximized
      </button>
      <button type="button" onClick={() => harness.resolveInitial(false)}>
        resolve-stale
      </button>
      <div data-testid="state">{isMaximized ? 'maximized' : 'restored'}</div>
    </div>
  );
}

const meta = {
  title: 'Hooks/useWindowMaximized',
  component: Harness,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof Harness>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EventBeforeInitialValueWins: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByTestId('state').textContent).toBe('restored');

    // 初期値の取得完了前に最大化イベントが届く
    await userEvent.click(
      canvas.getByRole('button', { name: 'emit-maximized' }),
    );
    await expect(canvas.getByTestId('state').textContent).toBe('maximized');

    // 遅れて返った古い初期値（false）で上書きされない
    await userEvent.click(
      canvas.getByRole('button', { name: 'resolve-stale' }),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    await expect(canvas.getByTestId('state').textContent).toBe('maximized');
  },
};
