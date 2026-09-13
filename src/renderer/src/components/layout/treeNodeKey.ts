import type { TreeNode } from '#preload/index.d';

export function treeNodeKey(node: Pick<TreeNode, 'id' | 'type'>): string {
  return `${node.type}-${node.id}`;
}
