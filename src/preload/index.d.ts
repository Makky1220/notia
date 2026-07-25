import { ElectronAPI } from '@electron-toolkit/preload';

export interface NoteFile {
  name: string;
  path: string;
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
    };
  }
}
