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

declare global {
  interface Window {
    electron: ElectronAPI;
    api: {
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
      createDailyNote: (folderPath: string) => Promise<NoteFile>;
      deleteFolder: (folderPath: string) => Promise<boolean>;
      renameFolder: (oldPath: string, newName: string) => Promise<TreeNode>;
    };
  }
}
