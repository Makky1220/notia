import type { Meta, StoryObj } from '@storybook/react-vite';

import { DiffView } from './DiffView';
import { mockDiffContent } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/git/DiffView',
  component: DiffView,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DiffView>;

export default meta;

type Story = StoryObj<typeof meta>;

export const WithChanges: Story = {
  args: {
    diffContent: mockDiffContent,
    filePath: 'src/renderer/src/App.tsx',
  },
};

export const NoChanges: Story = {
  args: {
    diffContent: '',
    filePath: 'src/renderer/src/App.tsx',
  },
};
