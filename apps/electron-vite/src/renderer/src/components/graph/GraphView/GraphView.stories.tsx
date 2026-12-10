import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import type { GraphData } from '#preload/index.d';
import {
  DEFAULT_GRAPH_SETTINGS,
  type GraphSettings,
} from '#shared/graph-settings';

import { GraphView } from './GraphView';

/**
 * 5 ノードのフィクスチャ。
 *
 * n1 - n2 - n3 と n1 - n3 の三角形 + 孤立気味の n4 - n5。
 * n1 をホバーすると隣接は n2 / n3、非隣接は n4 / n5 になる。
 */
const graphData: GraphData = {
  nodes: [
    { id: 'n1', title: 'Alpha', folderId: null, updatedAt: 1, degree: 2 },
    { id: 'n2', title: 'Beta', folderId: null, updatedAt: 2, degree: 2 },
    { id: 'n3', title: 'Gamma', folderId: null, updatedAt: 3, degree: 2 },
    { id: 'n4', title: 'Delta', folderId: null, updatedAt: 4, degree: 1 },
    { id: 'n5', title: 'Epsilon', folderId: null, updatedAt: 5, degree: 1 },
  ],
  edges: [
    { source: 'n1', target: 'n2' },
    { source: 'n2', target: 'n3' },
    { source: 'n1', target: 'n3' },
    { source: 'n4', target: 'n5' },
  ],
};

/** 力学パラメータが既定値と違う設定（長いリンク距離 / 強い中心引力）。 */
const CUSTOM_SETTINGS: GraphSettings = { linkDistance: 1.5, gravity: 8 };

/** ノードボタンの accessible name に一致する正则。 */
const NODE_NAME = /^(Alpha|Beta|Gamma|Delta|Epsilon)$/;

interface Point {
  x: number;
  y: number;
}

/** `translate(Xpx, Ypx)` から画面座標を取り出す。 */
function parseTranslate(transform: string): Point | null {
  const matched = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(transform);
  if (!matched) return null;
  return { x: Number(matched[1]), y: Number(matched[2]) };
}

/** 2 点間の距離。 */
function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * レイアウトが収束するまで待つ。
 *
 * alpha が収束判定を下回ると RAF ループが止まるので、200ms ぶんの間隔で
 * 位置を比べ、変わらなくなった時点を収束とみなす。
 */
async function waitForSettled(node: HTMLElement): Promise<void> {
  const deadline = Date.now() + 10000;
  let previous = node.style.transform;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const current = node.style.transform;
    if (current !== '' && current === previous) return;
    previous = current;
  }
  throw new Error('レイアウトが収束しませんでした');
}

/**
 * 力学パラメータの比較用ハーネス。
 *
 * 左は引数で渡された力学パラメータ、右は既定値で描画する。同じサイズで
 * 描画するので、ノード位置の差は力学パラメータの違いだけを反映する。
 */
function GraphViewComparison({
  data,
  onOpenNote,
  settings,
}: {
  data: GraphData;
  onOpenNote: (id: string) => void;
  settings: GraphSettings;
}) {
  return (
    <div className="flex h-[600px] w-full">
      <div className="h-full w-1/2">
        <GraphView data={data} onOpenNote={onOpenNote} settings={settings} />
      </div>
      <div className="h-full w-1/2">
        <GraphView data={data} onOpenNote={onOpenNote} />
      </div>
    </div>
  );
}

/**
 * 設定変更で再平衡することを確認するハーネス。
 *
 * 力学パラメータは state で持ち、「Apply custom settings」ボタンで
 * 既定値からカスタム値へ差し替える。
 */
function GraphViewSettingsHarness({
  data,
  onOpenNote,
}: {
  data: GraphData;
  onOpenNote: (id: string) => void;
}) {
  const [settings, setSettings] = useState<GraphSettings>(
    DEFAULT_GRAPH_SETTINGS,
  );
  return (
    <div>
      <button
        type="button"
        className="mb-2 rounded border border-app-border px-2 py-1 text-sm"
        onClick={() => setSettings(CUSTOM_SETTINGS)}
      >
        Apply custom settings
      </button>
      <div className="h-[600px] w-full">
        <GraphView data={data} onOpenNote={onOpenNote} settings={settings} />
      </div>
    </div>
  );
}

const meta = {
  title: 'Components/graph/GraphView',
  component: GraphView,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-[600px] w-full bg-app-bg text-app-text-primary">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GraphView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    data: graphData,
    onOpenNote: fn(),
  },
  play: async ({ canvas, args }) => {
    await expect(canvas.getAllByRole('button')).toHaveLength(5);
    await userEvent.click(canvas.getByRole('button', { name: 'Alpha' }));
    await expect(args.onOpenNote).toHaveBeenCalledWith('n1');
  },
};

export const NoEdges: Story = {
  args: {
    data: { nodes: graphData.nodes, edges: [] },
    onOpenNote: fn(),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText('本文に [[ノート名]] を書くとつながります'),
    ).toBeVisible();
  },
};

export const Empty: Story = {
  args: {
    data: { nodes: [], edges: [] },
    onOpenNote: fn(),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('ノートがありません')).toBeVisible();
  },
};

export const HoverHighlightsNeighbors: Story = {
  args: {
    data: graphData,
    onOpenNote: fn(),
  },
  play: async ({ canvas }) => {
    await userEvent.hover(canvas.getByRole('button', { name: 'Alpha' }));
    await waitFor(async () => {
      // ホバー中ノードと隣接ノードはハイライト、非隣接は減光される
      await expect(
        canvas.getByRole('button', { name: 'Alpha' }).dataset.highlighted,
      ).toBe('true');
      await expect(
        canvas.getByRole('button', { name: 'Beta' }).dataset.highlighted,
      ).toBe('true');
      await expect(
        canvas.getByRole('button', { name: 'Delta' }).dataset.dimmed,
      ).toBe('true');
    });
  },
};

/**
 * 既定値以外の力学パラメータを渡したとき、別の平衡位置へ収束すること。
 *
 * 同じ seed / 同じ大きさでも、リンク距離（理想エッジ長）と中心引力が違えば
 * 平衡位置も違うので、両者のノード位置は一致しない。
 */
export const CustomSettings: Story = {
  args: {
    data: graphData,
    onOpenNote: fn(),
    settings: CUSTOM_SETTINGS,
  },
  render: (args) => (
    <GraphViewComparison
      data={args.data}
      onOpenNote={args.onOpenNote}
      settings={args.settings ?? DEFAULT_GRAPH_SETTINGS}
    />
  ),
  play: async ({ canvas }) => {
    // 左右それぞれのビューが 5 ノード分のボタンを描画する
    await waitFor(async () => {
      await expect(canvas.getAllByRole('button')).toHaveLength(10);
    });

    const [custom, fallback] = canvas.getAllByRole('button', {
      name: 'Alpha',
    });

    // 両方のビューを収束させてから比べる（アニメーションの途中で比べると
    // 描画の進み具合の差を拾ってしまう）
    await waitForSettled(custom);
    await waitForSettled(fallback);

    const customTransform = custom.style.transform;
    const fallbackTransform = fallback.style.transform;
    await expect(customTransform).not.toBe('');
    await expect(fallbackTransform).not.toBe('');
    // 力学パラメータが違うので平衡位置も違う
    await expect(customTransform).not.toBe(fallbackTransform);
  },
};

/**
 * 設定を変えたとき、ノード位置を保ったままアニメーションで再平衡すること。
 *
 * 1 フレームの移動量は温度（alpha × 最小辺 × 0.03）で上限が決まるため、
 * レイアウトを作り直して初期位置へ飛ぶのではなく、位置保持のまま
 * 数十 px 以内で動き始める。
 */
export const SettingsChangeKeepsPositions: Story = {
  args: {
    data: graphData,
    onOpenNote: fn(),
  },
  render: (args) => (
    <GraphViewSettingsHarness data={args.data} onOpenNote={args.onOpenNote} />
  ),
  play: async ({ canvas }) => {
    const nodeButtons = canvas.getAllByRole('button', { name: NODE_NAME });
    await expect(nodeButtons).toHaveLength(5);

    // 1 フレームごとの位置を記録する
    const frames = new Map<Element, string[]>();
    for (const node of nodeButtons) {
      const list: string[] = [];
      frames.set(node, list);
      const observer = new MutationObserver(() => {
        list.push(node.style.transform);
      });
      observer.observe(node, { attributes: true, attributeFilter: ['style'] });
    }

    // 収束するまで待つ（収束すると RAF が止まる）
    await waitForSettled(nodeButtons[0]!);

    // 収束後の位置
    const before = new Map<Element, string>();
    for (const node of nodeButtons) before.set(node, node.style.transform);
    for (const list of frames.values()) list.length = 0;

    await userEvent.click(
      canvas.getByRole('button', { name: 'Apply custom settings' }),
    );

    // 設定変更で再加熱され、位置が動き出す
    await waitFor(async () => {
      await expect(nodeButtons[0]!.style.transform).not.toBe(
        before.get(nodeButtons[0]!),
      );
    });

    // 複数フレームかけて動く（アニメーションで再平衡する）
    await waitFor(async () => {
      const total = [...frames.values()].reduce(
        (sum, list) => sum + list.length,
        0,
      );
      await expect(total).toBeGreaterThan(1);
    });

    // 1 フレーム目の移動は小さい = 作り直さず位置を保ったまま再平衡する
    for (const node of nodeButtons) {
      const start = parseTranslate(before.get(node) ?? '');
      await expect(start).not.toBeNull();
      const first = (frames.get(node) ?? [])
        .map(parseTranslate)
        .find((point) => point && distance(start!, point) > 0.5);
      await expect(first).toBeTruthy();
      await expect(distance(start!, first!)).toBeLessThan(40);
    }
  },
};
