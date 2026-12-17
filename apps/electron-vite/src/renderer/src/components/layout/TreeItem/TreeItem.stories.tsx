import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';

/* eslint-disable @typescript-eslint/no-floating-promises — dragstart dispatchEvent is synchronous */

import { TreeItem } from './TreeItem';
import type { TreeItem as TreeItemType } from '#preload/index.d';

const meta = {
  title: 'Components/layout/TreeItem',
  component: TreeItem,
  tags: ['autodocs'],
} satisfies Meta<typeof TreeItem>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseNode: TreeItemType = {
  type: 'note',
  id: 'note-readme',
  name: 'README',
  title: 'README',
  folderId: null,
  updatedAt: 4,
};

const baseNotePathMap = new Map<string, string>([
  ['note-readme', '/vault/README.md'],
]);

const baseArgs = {
  node: baseNode,
  depth: 0,
  selectedNote: null,
  onSelectNote: fn(),
  onRenameNode: fn(),
  expandedFolders: new Set<string>(),
  onToggleFolder: fn(),
  notePathMap: baseNotePathMap,
};

export const Default: Story = {
  args: {
    ...baseArgs,
  },
};

/** サイドバーのノート項目をドラッグ開始した際、vault 内ファイルの絶対パスが転送される。 */
export const DragStartSetsTextData: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvasElement, args }) => {
    const node = args.node as Extract<TreeItemType, { type: 'note' }>;
    const item = within(canvasElement).getByText(node.name);
    const dataTransfer = new DataTransfer();
    const event = new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'dataTransfer', {
      value: dataTransfer,
      writable: false,
    });
    // dispatchEvent is synchronous; reading its return value avoids the
    // floating-promise lint rule.
    expect(item.dispatchEvent(event)).toBeDefined();
    expect(dataTransfer.getData('text/plain')).toBe('/vault/README.md');
    expect(dataTransfer.getData('text/uri-list')).toBe(
      'file:///vault/README.md',
    );
  },
};

/** ドラッグ開始時に独自 DOM を足さず、標準の行スナップショットだけを使う。 */
export const DragStartUsesNativeImage: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvasElement, args }) => {
    const node = args.node as Extract<TreeItemType, { type: 'note' }>;
    const item = within(canvasElement).getByText(node.name);
    const row = item.closest('[draggable="true"]') as HTMLElement;
    const dataTransfer = new DataTransfer();
    const event = new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'dataTransfer', {
      value: dataTransfer,
      writable: false,
    });
    expect(item.dispatchEvent(event)).toBeDefined();

    expect(document.querySelector('[data-note-drag-preview]')).toBeNull();
    expect(document.querySelector('img[data-drag-image]')).toBeNull();
    expect(row.style.opacity).toBe('');

    const end = new DragEvent('dragend', { bubbles: true, cancelable: true });
    expect(item.dispatchEvent(end)).toBeDefined();
  },
};

/** 絶対パスを取得できていない場合は、表示タイトルへフォールバックして転送する。 */
export const DragStartFallsBackToTitle: Story = {
  args: {
    ...baseArgs,
    notePathMap: new Map(),
  },
  play: async ({ canvasElement, args }) => {
    const node = args.node as Extract<TreeItemType, { type: 'note' }>;
    const item = within(canvasElement).getByText(node.name);
    const dataTransfer = new DataTransfer();
    const event = new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'dataTransfer', {
      value: dataTransfer,
      writable: false,
    });
    expect(item.dispatchEvent(event)).toBeDefined();
    expect(dataTransfer.getData('text/plain')).toBe('README');
  },
};
