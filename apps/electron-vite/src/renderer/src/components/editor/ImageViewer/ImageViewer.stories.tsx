import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { useState } from 'react';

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
    await expect(dialog.getAttribute('aria-modal')).toBe('true');
    await expect(
      screen.getByRole('img', { name: 'Sample image' }),
    ).toBeTruthy();

    // Close button.
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close image preview' }),
    );
    await expect(args.onClose).toHaveBeenCalledTimes(1);

    // Escape.
    await userEvent.keyboard('{Escape}');
    await expect(args.onClose).toHaveBeenCalledTimes(2);

    // Backdrop click (the dialog itself, not the image or the button).
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await expect(args.onClose).toHaveBeenCalledTimes(3);
  },
};

const FocusReturnHarness = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open viewer
      </button>
      {open && (
        <ImageViewer
          src={SAMPLE_SRC}
          alt="Sample image"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

export const FocusReturnsToTrigger: Story = {
  render: () => <FocusReturnHarness />,
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole('button', { name: 'Open viewer' });
    trigger.focus();
    await userEvent.click(trigger);

    await screen.findByRole('dialog', { name: 'Image preview: Sample image' });
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(screen.queryByRole('dialog')).toBeNull();
    });
    await expect(document.activeElement).toBe(trigger);
  },
};
