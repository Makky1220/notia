import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import { Header } from './Header';

const meta = {
  title: 'Components/layout/Header',
  component: Header,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    locale: 'en',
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

export const Default: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, canvasElement, args }) => {
    const header = getHeader(canvasElement);

    // ヘッダー自体は drag、メニューボタンは no-drag の内側にある
    await expect(appRegion(header)).toBe('drag');
    const menuButton = header.querySelector('button');
    await expect(menuButton).not.toBeNull();
    await expect(closestNoDrag(menuButton)).not.toBeNull();

    // グラフ切替ボタンは右端の no-drag の内側にある
    const graphButton = canvas.getByRole('button', { name: 'Graph view' });
    await expect(closestNoDrag(graphButton)).not.toBeNull();

    await userEvent.click(menuButton!);
    await expect(args.onMenuClick).toHaveBeenCalled();
  },
};

export const SidebarClosed: Story = {
  args: {
    isOpen: false,
    onMenuClick: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const header = getHeader(canvasElement);

    await expect(appRegion(header)).toBe('drag');
    const menuButton = header.querySelector('button');
    await expect(menuButton).not.toBeNull();
    await expect(closestNoDrag(menuButton)).not.toBeNull();

    // サイドバーが閉じていてもメニューボタンは押せる
    await userEvent.click(menuButton!);
    await expect(args.onMenuClick).toHaveBeenCalled();
  },
};

export const GraphToggle: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    mainView: 'note',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, args }) => {
    const graphButton = canvas.getByRole('button', { name: 'Graph view' });

    // ノート表示中は aria-pressed が false、右端の no-drag の内側にある
    await expect(graphButton.getAttribute('aria-pressed')).toBe('false');
    await expect(closestNoDrag(graphButton)).not.toBeNull();

    await userEvent.click(graphButton);
    await expect(args.onToggleMainView).toHaveBeenCalledTimes(1);
  },
};

export const GraphToggleActive: Story = {
  args: {
    isOpen: true,
    onMenuClick: fn(),
    mainView: 'graph',
    onToggleMainView: fn(),
  },
  play: async ({ canvas, args }) => {
    const graphButton = canvas.getByRole('button', { name: 'Graph view' });

    // グラフ表示中は aria-pressed が true
    await expect(graphButton.getAttribute('aria-pressed')).toBe('true');

    await userEvent.click(graphButton);
    await expect(args.onToggleMainView).toHaveBeenCalledTimes(1);
  },
};
