import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';
import { useState } from 'react';

import { FontInput } from './FontInput';

const meta = {
  title: 'Components/ui/FontInput',
  component: FontInput,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="w-80 rounded-md bg-app-window p-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FontInput>;

export default meta;

type Story = StoryObj<typeof meta>;

interface FontInputProps {
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}

const StatefulFontInput = ({ value, ...rest }: FontInputProps) => {
  const [current, setCurrent] = useState(value);
  return (
    <FontInput
      {...rest}
      value={current}
      onChange={(next) => {
        setCurrent(next);
        rest.onChange(next);
      }}
    />
  );
};

export const Default: Story = {
  args: {
    value: 'SF Mono',
    placeholder: '"SF Mono", Menlo, monospace',
    onChange: fn(),
  },
};

export const FontFamilyStackEntered: Story = {
  args: {
    value: '"JetBrains Mono", "Hiragino Sans", monospace',
    placeholder: '"SF Mono", Menlo, monospace',
    onChange: fn(),
  },
};

export const EmptyWithPlaceholder: Story = {
  args: {
    value: '',
    placeholder: '"SF Mono", Menlo, monospace',
    onChange: fn(),
  },
};

export const UnavailableFontWarning: Story = {
  args: {
    value: 'My Dream Font, Yu Gothic',
    placeholder: '"SF Mono", Menlo, monospace',
    missingFamilies: ['My Dream Font'],
    onChange: fn(),
  },
};

export const TypingUpdatesValueAndCallsOnChange: Story = {
  args: {
    value: '',
    placeholder: '"SF Mono", Menlo, monospace',
    onChange: fn(),
  },
  render: (args) => <StatefulFontInput {...args} />,
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('textbox');
    await userEvent.type(input, 'Menlo');
    await expect(input).toHaveValue('Menlo');
    expect(args.onChange).toHaveBeenLastCalledWith('Menlo');
  },
};
