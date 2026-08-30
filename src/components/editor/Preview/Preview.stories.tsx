import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';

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

export const RelativeImage: Story = {
  args: {
    doc:
      'Dropped asset with a relative path:\n\n' +
      '![pic](assets/pic.png)\n\n' +
      '![nested pic](<../assets/nested photo.png>)',
    notePath: '/Users/me/notes/2024/note.md',
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      const images = canvasElement.querySelectorAll('.preview img');
      expect(images.length).toBe(2);
    });
    const images = canvasElement.querySelectorAll('.preview img');
    expect(images[0]?.getAttribute('src')).toBe(
      'asset://localhost/%2FUsers%2Fme%2Fnotes%2F2024%2Fassets%2Fpic.png',
    );
    expect(images[1]?.getAttribute('src')).toBe(
      'asset://localhost/%2FUsers%2Fme%2Fnotes%2Fassets%2Fnested%20photo.png',
    );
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
