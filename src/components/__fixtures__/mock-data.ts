import type { EditorTab, GitStatusResult, TreeNode } from '@/lib/types';

export const mockFolderTree: TreeNode[] = [
  {
    name: 'projects',
    path: '/notes/projects',
    type: 'folder',
    children: [
      {
        name: 'note-app.md',
        path: '/notes/projects/note-app.md',
        type: 'file',
      },
      {
        name: 'assets',
        path: '/notes/projects/assets',
        type: 'folder',
        children: [
          {
            name: 'screenshot.png',
            path: '/notes/projects/assets/screenshot.png',
            type: 'image',
          },
          {
            name: 'diagram.svg',
            path: '/notes/projects/assets/diagram.svg',
            type: 'image',
          },
        ],
      },
      {
        name: 'ideas',
        path: '/notes/projects/ideas',
        type: 'folder',
        children: [
          {
            name: 'side-project.md',
            path: '/notes/projects/ideas/side-project.md',
            type: 'file',
          },
        ],
      },
    ],
  },
  {
    name: 'daily',
    path: '/notes/daily',
    type: 'folder',
    children: [
      {
        name: '2026-08-21.md',
        path: '/notes/daily/2026-08-21.md',
        type: 'file',
      },
    ],
  },
  {
    name: 'README.md',
    path: '/notes/README.md',
    type: 'file',
  },
];

export const mockSelectedNote: TreeNode = {
  name: 'note-app.md',
  path: '/notes/projects/note-app.md',
  type: 'file',
};

export const mockGitStatus: GitStatusResult = {
  isRepo: true,
  branch: 'main',
  staged: [
    { path: 'src/renderer/src/App.tsx', status: 'M' },
    { path: 'src/new-feature.ts', status: 'A' },
  ],
  unstaged: [
    { path: 'README.md', status: 'M' },
    { path: 'src/renderer/src/components/header.tsx', status: 'D' },
  ],
  untracked: ['docs/architecture.md', 'notes/draft.md'],
  ahead: 2,
  behind: 1,
  hasRemote: true,
  currentRemoteUrl: 'https://github.com/user/notes.git',
};

export const mockGitStatusConflicted: GitStatusResult = {
  isRepo: true,
  branch: 'feature/rebase',
  staged: [],
  unstaged: [],
  conflicted: [
    { path: 'src/renderer/src/App.tsx', status: 'C' },
    { path: 'package.json', status: 'C' },
  ],
  untracked: [],
  ahead: 0,
  behind: 0,
  hasRemote: false,
  currentRemoteUrl: '',
};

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
  '- [ ] Sync via git',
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

export const mockDiffContent = [
  'diff --git a/src/renderer/src/App.tsx b/src/renderer/src/App.tsx',
  'index 83db48f..bf269f4 100644',
  '--- a/src/renderer/src/App.tsx',
  '+++ b/src/renderer/src/App.tsx',
  '@@ -10,7 +10,9 @@ import {',
  ' const App = () => {',
  '-  const [count, setCount] = useState(0);',
  '+  const [count, setCount] = useState<number>(0);',
  '+  const [ready, setReady] = useState(false);',
  '',
  '   useEffect(() => {',
  '     console.log("mounted");',
].join('\n');

export const mockDiffTab: EditorTab = {
  id: 'tab-diff-1',
  type: 'diff',
  diffFilePath: 'src/renderer/src/App.tsx',
  diffStaged: false,
  diffContent: mockDiffContent,
};
