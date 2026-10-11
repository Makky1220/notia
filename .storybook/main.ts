import type { StorybookConfig } from '@storybook/react-vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';

const dirname = path.dirname(fileURLToPath(import.meta.url));

const config: StorybookConfig = {
  stories: [
    '../src/renderer/**/*.mdx',
    '../src/renderer/**/*.stories.@(js|jsx|mjs|ts|tsx)',
  ],
  addons: [
    '@chromatic-com/storybook',
    '@storybook/addon-vitest',
    '@storybook/addon-a11y',
    '@storybook/addon-docs',
    '@storybook/addon-onboarding',
    '@storybook/addon-mcp',
  ],
  framework: '@storybook/react-vite',
  viteFinal: async (config) => {
    config.plugins ??= [];
    config.plugins.push(tailwindcss());

    config.resolve ??= {};
    config.resolve.alias = [
      ...(Array.isArray(config.resolve.alias) ? config.resolve.alias : []),
      {
        find: '#renderer',
        replacement: path.resolve(dirname, '../src/renderer/src'),
      },
      {
        find: '#preload',
        replacement: path.resolve(dirname, '../src/preload'),
      },
      {
        find: '#shared',
        replacement: path.resolve(dirname, '../src/shared'),
      },
    ];

    return config;
  },
};
export default config;
