import { describe, expect, it } from 'vitest';

import { treeNodeKey } from './treeNodeKey';

describe('treeNodeKey', () => {
  const types = ['folder', 'file'] as const;

  it('produces different keys for a folder and a file sharing the same numeric id', () => {
    const folderKey = treeNodeKey({ id: 1, type: 'folder' });
    const fileKey = treeNodeKey({ id: 1, type: 'file' });
    expect(folderKey).not.toBe(fileKey);
  });

  it.each([0, -1, 1])(
    'produces different keys across types for edge id %d',
    (id) => {
      expect(treeNodeKey({ type: 'folder', id })).not.toBe(
        treeNodeKey({ type: 'file', id }),
      );
    },
  );

  it('produces different keys for same-type nodes with different ids', () => {
    const firstKey = treeNodeKey({ id: 1, type: 'file' });
    const secondKey = treeNodeKey({ id: 2, type: 'file' });
    expect(firstKey).not.toBe(secondKey);
  });

  it('is stable for the same type and id', () => {
    const node = { id: 42, type: 'folder' };
    expect(treeNodeKey(node)).toBe(treeNodeKey(node));
  });

  it('never mixes type prefixes across every known type', () => {
    const keys = types.map((type) => treeNodeKey({ type, id: 42 }));
    expect(new Set(keys).size).toBe(types.length);
  });
});
