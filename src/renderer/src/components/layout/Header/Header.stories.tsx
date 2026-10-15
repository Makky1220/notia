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

const getHeaderRegions = (canvasElement: HTMLElement) => {
  const header = canvasElement.querySelector('header');
  const menu = header?.children.item(0);
  const tabStrip = header?.children.item(1);

  if (!menu || !tabStrip) {
    throw new Error('Expected the header menu and tab strip');
  }

  return { menu, tabStrip };
};

const getAppRegion = (element: Element) =>
  getComputedStyle(element).getPropertyValue('-webkit-app-region');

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
  },
  play: async ({ canvasElement, args }) => {
    const { menu, tabStrip } = getHeaderRegions(canvasElement);
    expect(getAppRegion(menu)).toBe('no-drag');
    expect(getAppRegion(tabStrip)).toBe('drag');

    const tabs = Array.from(tabStrip.children);
    expect(tabs).toHaveLength(2);
    for (const tab of tabs) {
      expect(getAppRegion(tab)).toBe('no-drag');
    }

    await userEvent.click(tabs[0]);
    expect(args.onSelectTab).toHaveBeenCalledWith(mockNoteTab.id);

    const closeButton = canvasElement.querySelector(
      'button[aria-label="Close tab"]',
    );
    if (!closeButton) {
      throw new Error('Expected a close-tab button');
    }
    await userEvent.click(closeButton);
    expect(args.onCloseTab).toHaveBeenCalledWith(mockNoteTab.id);
    expect(args.onSelectTab).toHaveBeenCalledTimes(1);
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
  },
  play: async ({ canvasElement }) => {
    const { menu, tabStrip } = getHeaderRegions(canvasElement);
    expect(getAppRegion(menu)).toBe('no-drag');
    expect(getAppRegion(tabStrip)).toBe('drag');
    expect(tabStrip.childElementCount).toBe(0);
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
