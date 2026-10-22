import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vite-plus/test';

/**
 * `#shared` is registered in several independent tool configs: the
 * electron-vite build, the Vitest runner, Storybook, and both TypeScript
 * projects. If one drifts, only some surfaces break (e.g. typecheck passes but
 * the bundled app cannot resolve the import). This guard keeps the wiring
 * honest so an alias change cannot silently skip a config.
 */
const APP_ROOT = fileURLToPath(new URL('../../', import.meta.url));

const ALIAS_CONFIGS: readonly string[] = [
  'electron.vite.config.ts',
  'vite.config.ts',
  '.storybook/main.ts',
  'tsconfig.node.json',
  'tsconfig.web.json',
];

describe('#shared alias wiring', () => {
  it.each(ALIAS_CONFIGS)('registers #shared in %s', (file) => {
    expect(readFileSync(path.join(APP_ROOT, file), 'utf8')).toContain(
      '#shared',
    );
  });
});
