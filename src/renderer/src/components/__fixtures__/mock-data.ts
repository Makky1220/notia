import type { DailyNote, EditorTab, TreeNode } from '#preload/index.d';

export const mockFolderTree: TreeNode[] = [
  {
    id: 1,
    name: 'projects',
    type: 'folder',
    children: [
      {
        id: 2,
        name: 'note-app',
        type: 'file',
      },
      {
        id: 3,
        name: 'ideas',
        type: 'folder',
        children: [
          {
            id: 4,
            name: 'side-project',
            type: 'file',
          },
        ],
      },
    ],
  },
  {
    id: 5,
    name: 'daily',
    type: 'folder',
    children: [
      {
        id: 6,
        name: '2026-08-21',
        type: 'file',
      },
    ],
  },
  {
    id: 7,
    name: 'README',
    type: 'file',
  },
];

export const mockSelectedNote: TreeNode = {
  id: 2,
  name: 'note-app',
  type: 'file',
};

export const mockDailyNotes: DailyNote[] = [{ date: '2026-08-21', noteId: 6 }];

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
  '  A[Open App] --> B{Folder selected?}',
  '  B -- yes --> C[Show notes]',
  '  B -- no --> D[Pick folder]',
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
  note: mockSelectedNote,
  content: sampleMarkdown,
};
