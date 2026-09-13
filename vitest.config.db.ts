import path from 'node:path';

import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const dbDir = path.dirname(fileURLToPath(import.meta.url));

// Node-environment unit tests for the database layer (repo / importer /
// migration runner). Kept separate from the storybook-test web project so the
// DB tests never load the renderer or any electron plugin.
export default defineConfig({
  test: {
    environment: 'node',
    include: [`${dbDir}/src/main/db/**/*.test.ts`],
    setupFiles: [`${dbDir}/src/main/db/test/setup.ts`],
    pool: 'threads',
  },
});
