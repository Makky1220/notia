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

export interface GitChange {
  path: string;
  status: string;
}

export interface GitStatusResult {
  isRepo: boolean;
  branch: string;
  staged: GitChange[];
  unstaged: GitChange[];
  conflicted: GitChange[];
  untracked: string[];
  ahead: number;
  behind: number;
  hasRemote: boolean;
  currentRemoteUrl: string;
}

export type EditorTab =
  | { id: string; type: 'note'; note: TreeNode | null; content: string }
  | {
      id: string;
      type: 'diff';
      diffFilePath: string;
      diffStaged: boolean;
      diffContent: string;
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
