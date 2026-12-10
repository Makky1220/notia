import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { userEvent } from 'vite-plus/test/browser';

import { DEFAULT_GRAPH_SETTINGS } from '#shared/graph-settings';
import { GraphSettings } from './GraphSettings';

const meta = {
  title: 'Components/settings/GraphSettings',
  component: GraphSettings,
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
} satisfies Meta<typeof GraphSettings>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * 制御コンポーネントなので stories 側では state を持たない。
 * 値を変えると `onChange` が呼ばれるが、DOM 上の値は props のまま
 * （React が制御値を復元する）。
 */
export const Default: Story = {
  args: {
    value: DEFAULT_GRAPH_SETTINGS,
    onChange: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    const linkDistance = canvas.getByRole('slider', {
      name: /Link distance/i,
    });
    const centerGravity = canvas.getByRole('slider', {
      name: /Center gravity/i,
    });
    await expect(linkDistance).toBeTruthy();
    await expect(centerGravity).toBeTruthy();

    // 既定値の表示（linkDistance 0.60 / gravity 2.0）
    await expect(canvas.getByText('0.60')).toBeTruthy();
    await expect(canvas.getByText('2.0')).toBeTruthy();

    // スライダーは実ブラウザのキーボード操作で値を 1 ステップ動かす
    linkDistance.focus();
    await userEvent.keyboard('{ArrowRight}');

    await waitFor(async () => {
      await expect(args.onChange).toHaveBeenCalledWith({
        linkDistance: expect.closeTo(0.65, 5),
        gravity: 2,
      });
    });

    // Reset to defaults で両パラメータが既定値へ戻る
    await userEvent.click(
      canvas.getByRole('button', { name: 'Reset to defaults' }),
    );

    await waitFor(async () => {
      await expect(args.onChange).toHaveBeenCalledWith({
        linkDistance: 0.6,
        gravity: 2,
      });
    });
  },
};
