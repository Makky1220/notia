import { defineConfig } from 'vite-plus';

export default defineConfig({
  staged: {
    '*': 'vp check --fix',
  },
  fmt: {
    printWidth: 80,
    tabWidth: 2,
    useTabs: false,
    semi: true,
    singleQuote: true,
    jsxSingleQuote: false,
    trailingComma: 'all',
    bracketSpacing: true,
    bracketSameLine: false,
    ignorePatterns: [
      'node_modules',
      'apps/electron-vite/build',
      'apps/electron-vite/out',
      'apps/electron-vite/dist',
      'storybook-static',
      'coverage',
      'docs/evidence',
    ],
  },
  lint: {
    plugins: ['react', 'typescript', 'oxc'],
    ignorePatterns: [
      'apps/electron-vite/build',
      'apps/electron-vite/out',
      'apps/electron-vite/dist',
      'storybook-static',
      'coverage',
      'docs/evidence',
    ],
    rules: {
      'react/rules-of-hooks': 'error',
      // prop→state 同期や非同期ロード effect を正当なパターンとして多用して
      // いるため無効化する (React Compiler の助言ルール)。
      'react/set-state-in-effect': 'off',
      'react/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
        },
      ],
      'vite-plus/prefer-vite-plus-imports': 'error',
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: 'vite-plus',
        specifier: 'vite-plus/oxlint-plugin',
      },
    ],
  },
});
