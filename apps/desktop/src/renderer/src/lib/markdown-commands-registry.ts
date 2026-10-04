import { type EditorView } from '@codemirror/view';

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
    command: insertImage,
  },
];

export const filterSlashCommands = (query: string): SlashCommandOption[] => {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return SLASH_COMMANDS;
  return SLASH_COMMANDS.filter((option) =>
    option.name.toLowerCase().includes(normalized),
  );
};
