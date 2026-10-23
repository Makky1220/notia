import { type EditorView } from '@codemirror/view';

import { insertImages } from './image-insert';
import {
  blockquote,
  bold,
  bulletList,
  codeBlock,
  insertImage,
  insertLink,
  italic,
  orderedList,
  strikethrough,
} from './markdown-commands';

export type MarkdownCommand = (view: EditorView) => boolean;

export interface SlashCommandOption {
  name: string;
  description?: string;
  command: MarkdownCommand;
}

/**
 * Prefer the native file picker (main copies the chosen images) and fall back
 * to the plain `![alt](url)` scaffold when the preload bridge is unavailable
 * (e.g. unit tests / Storybook).
 */
const pickImage: MarkdownCommand = (view) => {
  const api = typeof window === 'undefined' ? undefined : window.api;
  if (!api?.pickImages) return insertImage(view);

  void (async () => {
    try {
      const result = await api.pickImages();
      if (!result || result.relPaths.length === 0) return;
      insertImages(view, result.relPaths);
    } catch {
      // Picker failures must not break the editor; per-file errors are
      // reported by the caller that owns the status line.
    }
  })();

  return true;
};

export const SLASH_COMMANDS: SlashCommandOption[] = [
  {
    name: 'bold',
    description: 'Bold text',
    command: bold,
  },
  {
    name: 'italic',
    description: 'Italicize text',
    command: italic,
  },
  {
    name: 'strikethrough',
    description: 'Strikethrough text',
    command: strikethrough,
  },
  {
    name: 'bullet list',
    description: 'Create a bullet list',
    command: bulletList,
  },
  {
    name: 'ordered list',
    description: 'Create a numbered list',
    command: orderedList,
  },
  {
    name: 'code block',
    description: 'Insert a code block',
    command: codeBlock,
  },
  {
    name: 'blockquote',
    description: 'Create a blockquote',
    command: blockquote,
  },
  {
    name: 'link',
    description: 'Insert a link',
    command: insertLink,
  },
  {
    name: 'image',
    description: 'Insert an image',
    command: pickImage,
  },
];

export const filterSlashCommands = (query: string): SlashCommandOption[] => {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter((option) =>
    option.name.toLowerCase().includes(normalized),
  );
};
