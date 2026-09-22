import { ElectronAPI } from '@electron-toolkit/preload';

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

export interface NoteSearchResult {
  name: string;
  path: string;
  folder: string;
}

export interface GitChange {
  path: string;
  status: string;
}

export interface GitStatusResult {
  isRepo: boolean;
  branch?: string;
  staged?: GitChange[];
  unstaged?: GitChange[];
  conflicted?: GitChange[];
  untracked?: string[];
  ahead?: number;
  behind?: number;
  hasRemote?: boolean;
  currentRemoteUrl?: string;
}

export interface EditorTab {
  id: string;
  type: 'note' | 'diff';
  note?: TreeNode;
  content?: string;
  diffFilePath?: string;
  diffStaged?: boolean;
  diffContent?: string;
}

export type ViewMode = 'editor' | 'split' | 'preview';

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
  keymap: Record<string, string>;
}

declare global {
  interface Window {
    electron: ElectronAPI;
    api: {
      readSettings: () => Promise<AppSettings | null>;
      updateSettings: (
        partial: Record<string, unknown>,
      ) => Promise<AppSettings>;
      selectFolder: () => Promise<{
        folderPath: string;
        files: NoteFile[];
      } | null>;
      readNote: (path: string) => Promise<string>;
      createNote: (folderPath: string, title: string) => Promise<NoteFile>;
      saveNote: (path: string, content: string) => Promise<boolean>;
      deleteNote: (path: string) => Promise<boolean>;
      renameNote: (oldPath: string, newPath: string) => Promise<NoteFile>;
      resizeWindow: (width: number, height: number) => Promise<void>;
      readDirectoryTree: (dirPath: string) => Promise<TreeNode[]>;
      searchNotes: (
        folderPath: string,
        query: string,
      ) => Promise<NoteSearchResult[]>;
      createFolder: (
        parentPath: string,
        folderName: string,
      ) => Promise<TreeNode>;
      listDailyNotes: (folderPath: string) => Promise<string[]>;
      createDailyNoteForDate: (
        folderPath: string,
        dateStr: string,
      ) => Promise<NoteFile>;
      createDailyNote: (folderPath: string) => Promise<NoteFile>;
      deleteFolder: (folderPath: string) => Promise<boolean>;
      renameFolder: (oldPath: string, newName: string) => Promise<TreeNode>;
      gitCheck: (folderPath: string) => Promise<boolean>;
      gitInit: (folderPath: string) => Promise<boolean>;
      gitStatus: (folderPath: string) => Promise<GitStatusResult>;
      gitAdd: (folderPath: string, files: string[]) => Promise<boolean>;
      gitUnstage: (folderPath: string, files: string[]) => Promise<boolean>;
      gitCommit: (folderPath: string, message: string) => Promise<boolean>;
      gitPush: (folderPath: string) => Promise<boolean | { error: string }>;
      gitPull: (folderPath: string) => Promise<boolean>;
      gitAddRemote: (folderPath: string, url: string) => Promise<boolean>;
      gitDiff: (
        folderPath: string,
        file: string,
        staged?: boolean,
      ) => Promise<string>;
    };
  }
}
