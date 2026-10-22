import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import { Header } from './Header';
import { mockNoteTab } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/layout/Header',
  component: Header,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof Header>;

export default meta;

type Story = StoryObj<typeof meta>;

/** 要素の `-webkit-app-region` を inline style から読む。 */
const appRegion = (el: Element | null): string =>
  el instanceof HTMLElement
    ? el.style.getPropertyValue('-webkit-app-region')
    : '';

/** 指定要素の祖先で直近の `no-drag` 要素を返す（自身は含めない）。 */
const closestNoDrag = (el: Element | null): HTMLElement | null => {
  let node = el instanceof HTMLElement ? el.parentElement : null;
  while (node) {
    if (appRegion(node) === 'no-drag') return node;
    node = node.parentElement;
  }
  return null;
};

const getHeader = (canvasElement: HTMLElement): HTMLElement => {
  const header = canvasElement.querySelector('header');
  if (!(header instanceof HTMLElement)) {
    throw new Error('Header story did not render a <header> element');
  }
  return header;
};

export const WithTabs: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    tabs: [
      mockNoteTab,
      {
        ...mockNoteTab,
        id: 'tab-2',
        note: { id: 'n2', title: 'Second', folderId: null, updatedAt: 0 },
      },
    ],
    activeTabId: mockNoteTab.id,
    onSelectTab: fn(),
    onCloseTab: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, canvasElement, args }) => {
    const header = getHeader(canvasElement);

    // ヘッダー自体は drag、メニューボタンは no-drag の内側にある
    expect(appRegion(header)).toBe('drag');
    const menuButton = header.querySelector('button');
    expect(menuButton).not.toBeNull();
    expect(closestNoDrag(menuButton)).not.toBeNull();

    // タブ列の no-drag は残り幅いっぱいではなく、右側に drag の空きが残る
    const tabColumn = closestNoDrag(canvas.getByText('Second'));
    expect(tabColumn).not.toBeNull();
    const dragWrapper = tabColumn!.parentElement;
    expect(appRegion(dragWrapper)).toBe('drag');
    expect(tabColumn!.getBoundingClientRect().width).toBeLessThan(
      dragWrapper!.getBoundingClientRect().width,
    );

    // タブ選択と閉じるは no-drag 箱の中で今までどおり動く
    await userEvent.click(canvas.getByText('Second'));
    expect(args.onSelectTab).toHaveBeenCalledWith('tab-2');
    await userEvent.click(
      canvas.getAllByRole('button', { name: 'Close tab' })[0],
    );
    expect(args.onCloseTab).toHaveBeenCalledWith('tab-1');
  },
};

export const EmptyTabs: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    tabs: [],
    activeTabId: null,
    onSelectTab: fn(),
    onCloseTab: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvasElement }) => {
    const header = getHeader(canvasElement);

    // タブが無いとき、ヘッダー内の no-drag はメニューボタン側とグラフ切替ボタン側の 2 つ。
    // 残り幅は drag のままでウィンドウを移動できる。
    expect(appRegion(header)).toBe('drag');
    const noDrags = Array.from(
      header.querySelectorAll<HTMLElement>('*'),
    ).filter((el) => appRegion(el) === 'no-drag');
    expect(noDrags).toHaveLength(2);
    expect(noDrags[0].contains(header.querySelector('button'))).toBe(true);
  },
};

export const SidebarClosed: Story = {
  args: {
    isOpen: false,
    onMenuClick: fn(),
    tabs: [mockNoteTab],
    activeTabId: mockNoteTab.id,
    onSelectTab: fn(),
    onCloseTab: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, canvasElement, args }) => {
    const header = getHeader(canvasElement);

    expect(appRegion(header)).toBe('drag');
    const menuButton = header.querySelector('button');
    expect(menuButton).not.toBeNull();
    expect(closestNoDrag(menuButton)).not.toBeNull();

    // タブ列は no-drag だが、右側の空きは drag のまま残る
    const tabColumn = closestNoDrag(canvas.getByText('note-app'));
    expect(tabColumn).not.toBeNull();
    const dragWrapper = tabColumn!.parentElement;
    expect(appRegion(dragWrapper)).toBe('drag');
    expect(tabColumn!.getBoundingClientRect().width).toBeLessThan(
      dragWrapper!.getBoundingClientRect().width,
    );

    // サイドバーが閉じていてもメニューボタンは押せる
    await userEvent.click(menuButton!);
    expect(args.onMenuClick).toHaveBeenCalled();
  },
};

export const GraphToggle: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    tabs: [mockNoteTab],
    activeTabId: mockNoteTab.id,
    onSelectTab: fn(),
    onCloseTab: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, args }) => {
    const graphButton = canvas.getByRole('button', { name: 'Graph view' });

    // ノート表示中は aria-pressed が false、右端の no-drag の内側にある
    expect(graphButton.getAttribute('aria-pressed')).toBe('false');
    expect(closestNoDrag(graphButton)).not.toBeNull();

    await userEvent.click(graphButton);
    expect(args.onToggleMainView).toHaveBeenCalledTimes(1);
  },
};

export const GraphToggleActive: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    tabs: [mockNoteTab],
    activeTabId: mockNoteTab.id,
    onSelectTab: fn(),
    onCloseTab: fn(),
    mainView: 'graph',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, args }) => {
    const graphButton = canvas.getByRole('button', { name: 'Graph view' });

    // グラフ表示中は aria-pressed が true
    expect(graphButton.getAttribute('aria-pressed')).toBe('true');

    await userEvent.click(graphButton);
    expect(args.onToggleMainView).toHaveBeenCalledTimes(1);
  },
};
