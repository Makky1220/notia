function walk(node: any, parent: any): void {
  if (!node || typeof node !== 'object') return;

  if (
    node.type === 'element' &&
    node.tagName === 'input' &&
    node.properties?.type === 'checkbox' &&
    parent?.position?.start?.line != null
  ) {
    node.properties['data-source-line'] = parent.position.start.line;
  }

  const children = node.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      walk(child, node);
    }
  }
}

export function rehypeTaskCheckbox() {
  return (tree: any) => {
    walk(tree, null);
  };
}
