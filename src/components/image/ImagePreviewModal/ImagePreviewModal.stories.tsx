import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { ImagePreviewModal } from './ImagePreviewModal';

const meta = {
  title: 'Components/image/ImagePreviewModal',
  component: ImagePreviewModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ImagePreviewModal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Open: Story = {
  args: {
    open: true,
    title: 'screenshot.png',
    path: '/notes/projects/assets/screenshot.png',
    onClose: fn(),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('screenshot.png');
    const img = canvasElement.querySelector('img');
    expect(img?.getAttribute('src')).toContain('asset://localhost/');
  },
};

export const OverlayClose: Story = {
  args: {
    open: true,
    title: 'diagram.svg',
    path: '/notes/projects/assets/diagram.svg',
    onClose: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('diagram.svg');
    await userEvent.keyboard('{Escape}');
    expect(args.onClose).toHaveBeenCalled();
  },
};
