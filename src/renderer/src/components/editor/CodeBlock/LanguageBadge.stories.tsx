import type { Meta, StoryObj } from '@storybook/react-vite';

import { resolveCodeLanguage } from '#renderer/lib/code-language';

import { LanguageBadge } from './LanguageBadge';

const SAMPLE_IDS = [
  'javascript',
  'typescript',
  'jsx',
  'tsx',
  'json',
  'html',
  'css',
  'scss',
  'markdown',
  'python',
  'ruby',
  'go',
  'rust',
  'c',
  'cpp',
  'php',
  'shell',
  'yaml',
  'vue',
  'swift',
  'kotlin',
  'docker',
  'tex',
  'graphql',
  'java',
  'csharp',
  'sql',
  'foobar',
];

const meta = {
  title: 'Components/editor/LanguageBadge',
  component: LanguageBadge,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story) => (
      <div className="w-[480px] rounded-lg border border-app-border bg-app-bg p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof LanguageBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Renders one badge per sampled language id (logos + monogram fallbacks). */
export const AllLanguages: Story = {
  args: {
    language: resolveCodeLanguage('javascript')!,
  },
  render: () => (
    <>
      {SAMPLE_IDS.map((id) => {
        const language = resolveCodeLanguage(id);
        return language ? <LanguageBadge key={id} language={language} /> : null;
      })}
    </>
  ),
};
