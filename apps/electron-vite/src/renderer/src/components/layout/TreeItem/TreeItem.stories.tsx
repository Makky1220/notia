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

const baseNotePathMap = new Map<string, string>([['note-readme', 'README.md']]);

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

/** サイドバーのノート項目をドラッグ開始した際、ノートの vault 内相対パスが text/plain として転送される。 */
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
    expect(dataTransfer.getData('text/plain')).toBe('README.md');
  },
};
