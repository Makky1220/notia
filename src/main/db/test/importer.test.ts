import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { closeDb, initWithConfig } from '../client';
import { getClient } from '../client';
import { runMigrations } from '../migrate';
import { importFilesFromFolder, hasAnyContent } from '../importer';
import { readTree } from '../repo';
import { freshDbUrl } from './setup';

describe('importer', () => {
  beforeEach(async () => {
    await initWithConfig({ url: freshDbUrl(), offline: true });
    await runMigrations(getClient());
  });
  afterEach(async () => {
    await closeDb();
  });

  it('imports a tree of markdown notes', async () => {
    const root = mkdtempSync(join(tmpdir(), 'napp-import-'));
    writeFileSync(join(root, 'a.md'), '# a');
    const sub = join(root, 'docs');
    mkdirSync(sub);
    writeFileSync(join(sub, 'b.md'), '## b');

    const result = await importFilesFromFolder(root);
    expect(result.notes).toBeGreaterThan(0);
    expect(result.folders).toBeGreaterThan(0);
    expect(await hasAnyContent()).toBe(true);

    const tree = await readTree();
    expect(tree).toHaveLength(2);
  });
});
