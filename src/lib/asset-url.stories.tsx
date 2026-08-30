import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { relativeToAbsolute, toAssetUrl } from './asset-url';

const meta = {
  title: 'Lib/asset-url',
  parameters: {
    layout: 'center',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const AssetUrlHelpers: Story = {
  render: () => <div>asset-url helpers</div>,
  play: async () => {
    expect(relativeToAbsolute('/vault/note.md', 'assets/pic.png')).toBe(
      '/vault/assets/pic.png',
    );
    expect(relativeToAbsolute('/vault/2024/note.md', '../assets/pic.png')).toBe(
      '/vault/assets/pic.png',
    );
    expect(
      relativeToAbsolute(
        '/vault/projects/a/note.md',
        '../../../assets/pic.png',
      ),
    ).toBe('/assets/pic.png');
    expect(
      relativeToAbsolute('C:\\vault\\note.md', '..\\assets\\pic.png'),
    ).toBe('C:/assets/pic.png');
    expect(relativeToAbsolute('/vault/note.md', '/abs/pic.png')).toBe(
      '/abs/pic.png',
    );
    expect(relativeToAbsolute('/vault/note.md', 'C:\\abs\\pic.png')).toBe(
      'C:/abs/pic.png',
    );
    expect(
      relativeToAbsolute('/vault/2024/note.md', '../assets/nested%20photo.png'),
    ).toBe('/vault/assets/nested photo.png');

    expect(toAssetUrl('/vault/assets/pic.png')).toBe(
      'asset://localhost/%2Fvault%2Fassets%2Fpic.png',
    );
    expect(toAssetUrl('/vault/assets/my photo.png')).toBe(
      'asset://localhost/%2Fvault%2Fassets%2Fmy%20photo.png',
    );
    expect(toAssetUrl('C:/vault/assets/pic.png')).toBe(
      'asset://localhost/C%3A%2Fvault%2Fassets%2Fpic.png',
    );
  },
};
