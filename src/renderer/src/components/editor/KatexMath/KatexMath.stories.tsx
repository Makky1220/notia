import type { Meta, StoryObj } from '@storybook/react-vite';

import { KatexMath } from './KatexMath';

const meta = {
  title: 'Components/editor/KatexMath',
  component: KatexMath,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
} satisfies Meta<typeof KatexMath>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Inline: Story = {
  args: {
    tex: 'e^{i\\pi} + 1 = 0',
    display: false,
  },
};

export const DisplayBlock: Story = {
  args: {
    tex: '\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}',
    display: true,
  },
};

export const InvalidSyntax: Story = {
  args: {
    tex: '\\notacommand{x}',
    display: true,
  },
};
