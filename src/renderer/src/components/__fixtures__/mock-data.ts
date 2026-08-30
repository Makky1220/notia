import type { EditorTab } from '@/lib/types';

const codeBlock = [
  '```ts',
  'interface Note {',
  '  id: string;',
  '  title: string;',
  '}',
  '```',
].join('\n');

const mermaidBlock = [
  '```mermaid',
  'graph TD',
  '  A[Open App] --> B{Write note}',
  '  B --> C[Preview renders]',
  '```',
].join('\n');

export const sampleMarkdown = [
  '# Note App Desktop',
  '',
  'A **Markdown** note app built with *Electron* and ~~plain text~~ React.',
  '',
  '## Features',
  '',
  '- [x] CodeMirror editor',
  '- [x] Live preview',
  '- [ ] Sync via Turso',
  '',
  '## Code',
  '',
  codeBlock,
  '',
  'Inline code like `npm run dev` works too.',
  '',
  '## Math',
  '',
  "Euler's identity: $e^{i\\pi} + 1 = 0$",
  '',
  '$$',
  '\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}',
  '$$',
  '',
  '## Diagram',
  '',
  mermaidBlock,
  '',
  '| Column A | Column B |',
  '| -------- | -------- |',
  '| cell     | cell     |',
  '',
  '> Blockquote with some wisdom.',
  '',
  '[Link](https://example.com) and an image:',
  '',
  '![alt text](https://placehold.co/120x40)',
].join('\n');

export const mockNoteTab: EditorTab = {
  id: 'tab-1',
  type: 'note',
  note: null,
  content: sampleMarkdown,
};
