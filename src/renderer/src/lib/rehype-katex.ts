type MathPart =
  | { type: 'text'; value: string }
  | { type: 'math'; tex: string; display: boolean };

const ESCAPED_DOLLAR = '\u0000';
const MATH_RE = /\$\$([\s\S]+?)\$\$|\$([^\n$]+)\$(?!\d)/g;

function splitMath(value: string): MathPart[] {
  const protectedText = value.replace(/\\\$/g, ESCAPED_DOLLAR);
  const parts: MathPart[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  MATH_RE.lastIndex = 0;
  while ((match = MATH_RE.exec(protectedText)) !== null) {
    const before = protectedText.slice(lastIndex, match.index);
    if (before) {
      parts.push({
        type: 'text',
        value: before.replaceAll(ESCAPED_DOLLAR, '$'),
      });
    }
    parts.push({
      type: 'math',
      tex: match[1] ?? match[2] ?? '',
      display: match[1] !== undefined,
    });
    lastIndex = match.index + match[0].length;
  }

  const tail = protectedText.slice(lastIndex);
  if (tail) {
    parts.push({ type: 'text', value: tail.replaceAll(ESCAPED_DOLLAR, '$') });
  }

  return parts;
}

const SKIP_TAGS = new Set([
  'code',
  'pre',
  'katex-math',
  'script',
  'style',
  'textarea',
]);

function katexMathNode(tex: string, display: boolean) {
  return {
    type: 'element',
    tagName: 'katex-math',
    properties: { tex, display },
    children: [],
  };
}

const isDollarPara = (node: any) =>
  node?.type === 'element' &&
  node.tagName === 'p' &&
  Array.isArray(node.children) &&
  node.children.length === 1 &&
  node.children[0].type === 'text' &&
  node.children[0].value.trim() === '$$';

const isPlainPara = (node: any) =>
  node?.type === 'element' &&
  node.tagName === 'p' &&
  Array.isArray(node.children) &&
  node.children.length === 1 &&
  node.children[0].type === 'text';

const isBlankText = (node: any) =>
  node?.type === 'text' && node.value.trim() === '';

function mergeDisplayBlocks(root: any) {
  const children = root.children;
  if (!Array.isArray(children)) return;

  const out: any[] = [];
  let i = 0;

  while (i < children.length) {
    const node = children[i];

    if (!isDollarPara(node)) {
      out.push(node);
      i++;
      continue;
    }

    const content: string[] = [];
    let j = i + 1;
    let merged = false;

    while (j < children.length) {
      const child = children[j];

      if (isBlankText(child)) {
        j++;
        continue;
      }

      if (isDollarPara(child)) {
        const tex = content.join('\n\n').trim();
        if (tex) out.push(katexMathNode(tex, true));
        else out.push(node);
        i = j + 1;
        merged = true;
        break;
      }

      if (!isPlainPara(child)) break;

      content.push(child.children[0].value);
      j++;
    }

    if (!merged) {
      out.push(node);
      i++;
    }
  }

  root.children = out;
}

function walkChildren(node: any): boolean {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'element' && SKIP_TAGS.has(node.tagName)) return false;

  const children = node.children;
  if (!Array.isArray(children)) return false;

  const next: any[] = [];
  let changed = false;

  for (const child of children) {
    if (child.type === 'text') {
      const parts = splitMath(child.value);
      if (parts.some((part) => part.type === 'math')) {
        for (const part of parts) {
          if (part.type === 'math') {
            next.push(katexMathNode(part.tex, part.display));
          } else {
            next.push({ type: 'text', value: part.value });
          }
        }
        changed = true;
      } else {
        next.push(child);
      }
    } else {
      if (walkChildren(child)) changed = true;
      next.push(child);
    }
  }

  if (changed) node.children = next;
  return changed;
}

export function rehypeKatex() {
  return (tree: any) => {
    mergeDisplayBlocks(tree);
    walkChildren(tree);
  };
}
