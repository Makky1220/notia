import type { Meta, StoryObj } from '@storybook/react-vite';

import { CodeBlock } from './CodeBlock';

const meta = {
  title: 'Components/editor/CodeBlock',
  component: CodeBlock,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story) => (
      <div className="w-[480px] rounded-lg border border-app-border bg-app-bg p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CodeBlock>;

export default meta;

type Story = StoryObj<typeof meta>;

export const TypeScript: Story = {
  args: {
    inline: false,
    className: 'language-ts',
    children: [
      'interface Note {',
      '  id: string;',
      '  title: string;',
      '}',
      '',
      'const note: Note = { id: "1", title: "Hello" };',
    ].join('\n'),
  },
};

export const LanguageIcon: Story = {
  args: {
    inline: false,
    className: 'language-python',
    children: [
      'def greet(name: str) -> str:',
      '    return f"Hello, {name}"',
    ].join('\n'),
  },
};

export const MonogramFallback: Story = {
  args: {
    inline: false,
    className: 'language-java',
    children: [
      'public class Main {',
      '    public static void main(String[] args) {}',
      '}',
    ].join('\n'),
  },
};

export const PlainCode: Story = {
  args: {
    inline: false,
    className: 'language-bash',
    children: 'pnpm install\npnpm dev',
  },
};

export const UnknownLanguage: Story = {
  args: {
    inline: false,
    className: 'language-foobar',
    children: 'some custom language content\nsecond line',
  },
};

export const InlineCode: Story = {
  args: {
    inline: true,
    className: undefined,
    children: 'npm run dev',
  },
};

export const MermaidSource: Story = {
  args: {
    inline: false,
    className: 'language-mermaid',
    children: ['graph LR', '  A --> B', '  B --> C'].join('\n'),
  },
};
