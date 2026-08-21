import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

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
