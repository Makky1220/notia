import { ElectronAPI } from '@electron-toolkit/preload';

export interface TreeNode {
  id: number;
  name: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
}

export interface DailyNote {
  date: string;
  noteId: number;
}

export interface ImportResult {
  folders: number;
  notes: number;
}

export interface EditorTab {
  id: string;
  type: 'note';
  note?: TreeNode;
  content?: string;
}

export type ViewMode = 'editor' | 'split' | 'preview';

export interface SettingsFont {
  ui: string;
  editor: string;
  size: number;
}

export interface SyncStatus {
  configured: boolean;
  mode: 'local' | 'remote';
  ok: boolean;
  error: string | null;
  recovered: boolean;
}

export interface AppSettings {
  version: number;
  notesFolder: string;
  notesImported: boolean;
  themeId: string;
  disabledPlugins: string[];
  fontSettings: SettingsFont;
  tursoDatabaseUrl: string;
  tursoAuthToken: string;
}

declare global {
  interface Window {
    electron: ElectronAPI;
    api: {
      readSettings: () => Promise<AppSettings | null>;
      updateSettings: (
        partial: Record<string, unknown>,
      ) => Promise<AppSettings>;
      selectFolder: () => Promise<{ folderPath: string } | null>;
      importNotes: (folderPath: string) => Promise<ImportResult>;
      readTree: () => Promise<TreeNode[]>;
      readNote: (id: number) => Promise<string>;
      createNote: (folderId: number | null, title: string) => Promise<TreeNode>;
      saveNote: (id: number, content: string) => Promise<boolean>;
      renameNote: (id: number, title: string) => Promise<boolean>;
      deleteNote: (id: number) => Promise<boolean>;
      createFolder: (
        parentId: number | null,
        name: string,
      ) => Promise<TreeNode>;
      renameFolder: (id: number, name: string) => Promise<boolean>;
      deleteFolder: (id: number) => Promise<boolean>;
      listDailyNotes: () => Promise<DailyNote[]>;
      createDailyNote: (dateStr: string) => Promise<TreeNode>;
      syncNow: () => Promise<SyncStatus>;
      getSyncStatus: () => Promise<SyncStatus>;
      resizeWindow: (width: number, height: number) => Promise<void>;
    };
  }
}
