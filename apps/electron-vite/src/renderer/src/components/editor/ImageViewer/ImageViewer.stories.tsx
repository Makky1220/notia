import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, within } from 'storybook/test';

import { ImageViewer } from './ImageViewer';

const SAMPLE_SRC = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#2f6feb"/></svg>',
)}`;

const meta = {
  title: 'Components/editor/ImageViewer',
  component: ImageViewer,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  args: {
    src: SAMPLE_SRC,
    alt: 'Sample image',
    onClose: fn(),
  },
} satisfies Meta<typeof ImageViewer>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Open: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole('dialog', {
      name: 'Image preview: Sample image',
    });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('img', { name: 'Sample image' })).toBeTruthy();

    // Close button.
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close image preview' }),
    );
    expect(args.onClose).toHaveBeenCalledTimes(1);

    // Escape.
    await userEvent.keyboard('{Escape}');
    expect(args.onClose).toHaveBeenCalledTimes(2);

    // Backdrop mousedown (the dialog itself, not the image or the button).
    dialog.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(args.onClose).toHaveBeenCalledTimes(3);
  },
};
