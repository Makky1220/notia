import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import type { GraphData } from '#preload/index.d';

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
    expect(canvas.getAllByRole('button')).toHaveLength(5);
    await userEvent.click(canvas.getByRole('button', { name: 'Alpha' }));
    expect(args.onOpenNote).toHaveBeenCalledWith('n1');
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
    await waitFor(() => {
      // ホバー中ノードと隣接ノードはハイライト、非隣接は減光される
      expect(
        canvas.getByRole('button', { name: 'Alpha' }).dataset.highlighted,
      ).toBe('true');
      expect(
        canvas.getByRole('button', { name: 'Beta' }).dataset.highlighted,
      ).toBe('true');
      expect(canvas.getByRole('button', { name: 'Delta' }).dataset.dimmed).toBe(
        'true',
      );
    });
  },
};
