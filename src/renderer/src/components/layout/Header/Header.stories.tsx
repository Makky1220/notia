import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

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
};
