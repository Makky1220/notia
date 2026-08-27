import type { NoteFile, TreeNode, GitStatusResult, AppSettings } from './lib/types';

declare global {
  interface Window {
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
      createFolder: (parentPath: string, folderName: string) => Promise<TreeNode>;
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
      gitDiff: (folderPath: string, file: string, staged?: boolean) => Promise<string>;
    };
  }
}
