import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { markdownImage, relativeImagePath } from './image-import';

const meta = {
  title: 'Lib/image-import',
  parameters: {
    layout: 'center',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const ImageImportHelpers: Story = {
  render: () => <div>image-import helpers</div>,
  play: async () => {
    expect(relativeImagePath('/vault/note.md', '/vault/assets/pic.png')).toBe(
      'assets/pic.png',
    );
    expect(
      relativeImagePath('/vault/daily/2026-08-29.md', '/vault/assets/pic.png'),
    ).toBe('../assets/pic.png');
    expect(
      relativeImagePath('/vault/projects/a/b/c.md', '/vault/assets/pic.png'),
    ).toBe('../../../assets/pic.png');
    expect(
      relativeImagePath('C:\\vault\\daily\\a.md', 'C:\\vault\\assets\\pic.png'),
    ).toBe('../assets/pic.png');

    expect(markdownImage('pic', 'assets/pic.png')).toBe(
      '![pic](assets/pic.png)',
    );
    expect(markdownImage('my pic', 'assets/my pic.png')).toBe(
      '![my pic](<assets/my pic.png>)',
    );
    expect(markdownImage('photo', 'assets/photo (1).png')).toBe(
      '![photo](<assets/photo (1).png>)',
    );
  },
};
