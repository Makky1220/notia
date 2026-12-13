import type {
  EditorTab,
  NoteMeta,
  SearchResult,
  TrashedNote,
  TreeItem,
} from '#preload/index.d';
import type { TagSummary } from '#shared/tag-meta';

export const mockFolderTree: TreeItem[] = [
  {
    type: 'folder',
    id: 'folder-projects',
    name: 'projects',
    parentId: null,
    children: [
      {
        type: 'note',
        id: 'note-notia',
        name: 'notia',
        title: 'notia',
        folderId: 'folder-projects',
        updatedAt: 1,
      },
      {
        type: 'folder',
        id: 'folder-ideas',
        name: 'ideas',
        parentId: 'folder-projects',
        children: [
          {
            type: 'note',
            id: 'note-side-project',
            name: 'side-project',
            title: 'side-project',
            folderId: 'folder-ideas',
            updatedAt: 2,
          },
        ],
      },
    ],
  },
  {
    type: 'folder',
    id: 'folder-daily',
    name: 'daily',
    parentId: null,
    children: [
      {
        type: 'note',
        id: 'note-2026-08-21',
        name: '2026-08-21',
        title: '2026-08-21',
        folderId: 'folder-daily',
        updatedAt: 3,
      },
    ],
  },
  {
    type: 'note',
    id: 'note-readme',
    name: 'README',
    title: 'README',
    folderId: null,
    updatedAt: 4,
  },
];

export const mockSelectedNote: NoteMeta = {
  id: 'note-notia',
  title: 'notia',
  folderId: 'folder-projects',
  updatedAt: 1,
};

export const mockSearchResults: SearchResult[] = [
  {
    id: 'note-notia',
    title: 'notia',
    folderId: 'folder-projects',
    snippet: 'a **Markdown** note app built with React',
  },
  {
    id: 'note-side-project',
    title: 'side-project',
    folderId: 'folder-ideas',
    snippet: 'side project ideas and notes',
  },
  {
    id: 'note-readme',
    title: 'README',
    folderId: null,
    snippet: 'readme for the project',
  },
];

/** `tags:list` が返す形の、色・件数・手動順付きタグ一覧。 */
export const mockTags: TagSummary[] = [
  {
    id: 'tag:urgent',
    name: 'urgent',
    createdAt: 1,
    updatedAt: 5,
    noteCount: 3,
    lastUsedAt: 5,
    color: 'red',
    order: 0,
  },
  {
    id: 'tag:recipe',
    name: 'recipe',
    createdAt: 2,
    updatedAt: 4,
    noteCount: 1,
    lastUsedAt: 4,
    color: 'green',
    order: 1,
  },
  {
    id: 'tag:work',
    name: 'Work',
    createdAt: 3,
    updatedAt: 3,
    noteCount: 2,
    lastUsedAt: 3,
    color: 'blue',
    order: 2,
  },
  {
    id: 'tag:ippai',
    name: '日本語',
    createdAt: 4,
    updatedAt: 2,
    noteCount: 0,
    lastUsedAt: null,
    color: null,
    order: 3,
  },
];

/** `listNotesByTag` が返す形の、タグフィルタ結果。 */
export const mockTagFilteredNotes: NoteMeta[] = [
  {
    id: 'note-notia',
    title: 'notia',
    folderId: 'folder-projects',
    updatedAt: 1,
  },
  {
    id: 'note-readme',
    title: 'README',
    folderId: null,
    updatedAt: 4,
  },
];

/** ゴミ箱一覧（`trash:list` の戻り値）。削除日時の降順。 */
export const mockTrashedNotes: TrashedNote[] = [
  {
    id: 'note-deleted-recent',
    title: 'draft idea',
    folderId: 'folder-ideas',
    createdAt: 100,
    updatedAt: 200,
    deletedAt: 300,
  },
  {
    id: 'note-deleted-untitled',
    title: '',
    folderId: null,
    createdAt: 90,
    updatedAt: 150,
    deletedAt: 250,
  },
];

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
  '# Notia',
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
