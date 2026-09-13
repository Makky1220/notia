import { describe, expect, it } from 'vitest';

import { treeNodeKey } from './treeNodeKey';

describe('treeNodeKey', () => {
  it('produces different keys for a folder and a file sharing the same numeric id', () => {
    const folderKey = treeNodeKey({ id: 1, type: 'folder' });
    const fileKey = treeNodeKey({ id: 1, type: 'file' });
    expect(folderKey).not.toBe(fileKey);
  });

  it('produces different keys for same-type nodes with different ids', () => {
    const firstKey = treeNodeKey({ id: 1, type: 'file' });
    const secondKey = treeNodeKey({ id: 2, type: 'file' });
    expect(firstKey).not.toBe(secondKey);
  });

  it('is stable for the same type and id', () => {
    const node = { id: 42, type: 'folder' };
    expect(treeNodeKey(node)).toBe(treeNodeKey(node));
  });
});
