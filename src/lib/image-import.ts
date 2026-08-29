const normalizePath = (p: string): string => p.replace(/\\/g, '/');

export function relativeImagePath(notePath: string, assetPath: string): string {
  const fromSegs = normalizePath(notePath)
    .slice(0, normalizePath(notePath).lastIndexOf('/'))
    .split('/')
    .filter(Boolean);
  const toSegs = normalizePath(assetPath).split('/').filter(Boolean);

  let common = 0;
  while (
    common < fromSegs.length &&
    common < toSegs.length &&
    fromSegs[common] === toSegs[common]
  ) {
    common += 1;
  }

  const ups = '../'.repeat(fromSegs.length - common);
  const downs = toSegs.slice(common).join('/');
  return `${ups}${downs}`;
}

export function markdownImage(name: string, relativePath: string): string {
  const needsAngleBrackets = /[\s<>()\\]/.test(relativePath);
  const dest = needsAngleBrackets ? `<${relativePath}>` : relativePath;
  return `![${name}](${dest})`;
}
