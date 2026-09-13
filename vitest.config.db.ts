import path from 'node:path';

import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const dbDir = path.dirname(fileURLToPath(import.meta.url));

// Node-environment unit tests for the main-process layer (settings store,
// database repo / importer / migration runner) and pure renderer logic that
// never loads the real renderer (type-only imports only). Kept separate from
// the storybook-test web project so these tests never load the UI.
export default defineConfig({
  test: {
    environment: 'node',
    include: [
      `${dbDir}/src/main/**/*.test.ts`,
      `${dbDir}/src/renderer/src/components/layout/treeNodeKey.test.ts`,
    ],
    setupFiles: [`${dbDir}/src/main/db/test/setup.ts`],
    pool: 'threads',
  },
});
