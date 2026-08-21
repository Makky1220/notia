import type { Meta, StoryObj } from '@storybook/react-vite';

import { MermaidDiagram } from './MermaidDiagram';

const meta = {
  title: 'Components/editor/MermaidDiagram',
  component: MermaidDiagram,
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
} satisfies Meta<typeof MermaidDiagram>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Flowchart: Story = {
  args: {
    code: [
      'graph TD',
      '  A[Open App] --> B{Folder selected?}',
      '  B -- yes --> C[Show notes]',
      '  B -- no --> D[Pick folder]',
      '  D --> C',
    ].join('\n'),
  },
};

export const SequenceDiagram: Story = {
  args: {
    code: [
      'sequenceDiagram',
      '  Renderer->>Main: readNote(path)',
      '  Main-->>Renderer: content',
      '  Renderer->>Renderer: render preview',
    ].join('\n'),
  },
};

export const InvalidSyntax: Story = {
  args: {
    code: 'graph TD\n  A[broken',
  },
};
