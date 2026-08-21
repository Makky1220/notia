import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { Editor } from './Editor';

const meta = {
  title: 'Components/editor/Editor',
  component: Editor,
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
} satisfies Meta<typeof Editor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    initialDoc:
      '# Hello Editor\n\nThis is a **CodeMirror** markdown editor.\n\n- item one\n- item two\n',
    onChange: fn(),
    onViewReady: fn(),
  },
};

export const EmptyDocument: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
  },
};
