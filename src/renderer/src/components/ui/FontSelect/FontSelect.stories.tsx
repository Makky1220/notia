import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { FontSelect } from './FontSelect';

const meta = {
  title: 'Components/ui/FontSelect',
  component: FontSelect,
  tags: ['autodocs'],
} satisfies Meta<typeof FontSelect>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    value: 'SF Mono',
    options: ['SF Mono', 'Menlo', 'Monaco', 'Hiragino Sans', 'Yu Gothic'],
    onChange: fn(),
  },
};

export const CustomFontEntered: Story = {
  args: {
    value: 'My Custom Font',
    options: ['SF Mono', 'Menlo', 'Monaco', 'Hiragino Sans', 'Yu Gothic'],
    onChange: fn(),
  },
};
