import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { Preview } from './Preview';
import { sampleMarkdown } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/editor/Preview',
  component: Preview,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen bg-app-bg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Preview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RichDocument: Story = {
  args: {
    doc: sampleMarkdown,
    onCheckboxToggle: fn(),
  },
};

export const PlainText: Story = {
  args: {
    doc: 'Just a plain paragraph with **bold** and *italic* text.',
  },
};

export const EmptyDocument: Story = {
  args: {
    doc: '',
  },
};

export const GemojiShortcodes: Story = {
  args: {
    doc: [
      'Hello :smile: at 12:30 and :thumbsup:',
      '',
      'Inline code keeps `:wink:` literal.',
      '',
      '```js',
      "const code = ':smile:';",
      '```',
    ].join('\n'),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText('Hello 😄 at 12:30 and 👍', undefined, {
      timeout: 5000,
    });

    const preview = canvasElement.querySelector('.preview');
    const body = preview?.querySelector('p');
    expect(body?.textContent).toBe('Hello 😄 at 12:30 and 👍');

    const inlineCode = preview?.querySelector('p code');
    expect(inlineCode?.textContent).toBe(':wink:');

    expect(preview?.querySelector('pre')?.textContent).toContain("':smile:'");
  },
};

const imageDoc = [
  '![photo](assets/photo.png)',
  '',
  '![remote](https://placehold.co/600x400/png)',
].join('\n');

export const ImageSources: Story = {
  args: {
    doc: imageDoc,
  },
  play: async ({ canvasElement }) => {
    const images = await waitFor(() => {
      const found =
        canvasElement.querySelectorAll<HTMLImageElement>('.preview-image');
      expect(found).toHaveLength(2);
      return found;
    });

    expect(images[0].getAttribute('src')).toBe(
      'note-asset://vault/assets/photo.png',
    );
    expect(images[1].getAttribute('src')).toBe(
      'https://placehold.co/600x400/png',
    );
  },
};

export const ImageLightbox: Story = {
  args: {
    doc: '![remote](https://placehold.co/600x400/png)',
  },
  play: async ({ canvasElement }) => {
    const image = await waitFor(() => {
      const found =
        canvasElement.querySelector<HTMLImageElement>('.preview-image');
      expect(found).not.toBeNull();
      return found as HTMLImageElement;
    });

    // Click-to-open.
    image.focus();
    await userEvent.click(image);

    const dialog = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[role="dialog"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(dialog.getAttribute('aria-modal')).toBe('true');

    // Escape closes and returns focus to the image.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(image);
    });

    // Close button.
    await userEvent.click(image);
    const closeDialog = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[role="dialog"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await userEvent.click(
      within(closeDialog).getByRole('button', {
        name: 'Close image preview',
      }),
    );
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });

    // Backdrop mousedown (the image itself must not close it).
    await userEvent.click(image);
    const backdropDialog = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[role="dialog"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    const viewerImage = backdropDialog.querySelector<HTMLImageElement>(
      '.image-viewer-image',
    );
    expect(viewerImage).not.toBeNull();
    viewerImage?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    backdropDialog.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true }),
    );
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
  },
};
