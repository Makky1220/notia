export interface NoteFile {
  name: string;
  path: string;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder' | 'image';
  children?: TreeNode[];
}

export type EditorTab = {
  id: string;
  type: 'note';
  note: TreeNode | null;
  content: string;
};

export interface SettingsFont {
  ui: string;
  editor: string;
  size: number;
}

export interface AppSettings {
  version: number;
  notesFolder: string;
  themeId: string;
  disabledPlugins: string[];
  fontSettings: SettingsFont;
  vimMode: boolean;
}

export type ViewMode = 'editor' | 'split' | 'preview';
