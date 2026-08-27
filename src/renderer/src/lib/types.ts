export interface NoteFile {
  name: string;
  path: string;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
}

export interface GitChange {
  path: string;
  status: string;
}

export interface GitStatusResult {
  is_repo: boolean;
  branch: string;
  staged: GitChange[];
  unstaged: GitChange[];
  conflicted: GitChange[];
  untracked: string[];
  ahead: number;
  behind: number;
  has_remote: boolean;
  current_remote_url: string;
}

export interface SettingsFont {
  ui: string;
  editor: string;
  size: number;
}

export interface AppSettings {
  version: number;
  notes_folder: string;
  theme_id: string;
  disabled_plugins: string[];
  font_settings: SettingsFont;
}

export type ViewMode = 'editor' | 'split' | 'preview';
