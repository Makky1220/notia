import { invoke } from '@tauri-apps/api/core';
import type { NoteFile, TreeNode, GitStatusResult } from './types';

export interface SelectFolderResult {
  folder_path: string;
  files: NoteFile[];
}

export interface AppSettings {
  version: number;
  notes_folder: string;
  theme_id: string;
  disabled_plugins: string[];
  font_settings: {
    ui: string;
    editor: string;
    size: number;
  };
  vim_mode: boolean;
}

// Converts snake_case Rust response to camelCase for the frontend
function toCamel<T>(obj: T): T {
  if (Array.isArray(obj)) return obj.map(toCamel) as T;
  if (obj === null || typeof obj !== 'object') return obj;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    result[camelKey] = toCamel(value);
  }
  return result as T;
}

export const tauriApi = {
  async readSettings(): Promise<AppSettings | null> {
    const result = await invoke<AppSettings | null>('read_settings');
    return result ? toCamel(result) : null;
  },

  async updateSettings(partial: Record<string, unknown>): Promise<AppSettings> {
    // Convert camelCase keys to snake_case for Rust
    const snakePartial: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(partial)) {
      const snakeKey = key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
      snakePartial[snakeKey] = value;
    }
    const result = await invoke<AppSettings>('update_settings', {
      partial: snakePartial,
    });
    return toCamel(result);
  },

  async selectFolder(): Promise<{
    folderPath: string;
    files: NoteFile[];
  } | null> {
    try {
      const result = await invoke<SelectFolderResult>('select_folder');
      return {
        folderPath: result.folder_path,
        files: result.files,
      };
    } catch {
      return null;
    }
  },

  async readNote(path: string): Promise<string> {
    return invoke<string>('read_note', { filePath: path });
  },

  async createNote(folderPath: string, title: string): Promise<NoteFile> {
    return invoke<NoteFile>('create_note', { folderPath, title });
  },

  async saveNote(path: string, content: string): Promise<boolean> {
    return invoke<boolean>('save_note', { filePath: path, content });
  },

  async deleteNote(path: string): Promise<boolean> {
    return invoke<boolean>('delete_note', { filePath: path });
  },

  async renameNote(oldPath: string, newPath: string): Promise<NoteFile> {
    return invoke<NoteFile>('rename_note', { oldPath, newPath });
  },

  async importImage(
    sourcePath: string,
    destDir: string,
  ): Promise<{ name: string; path: string }> {
    return invoke<{ name: string; path: string }>('import_image', {
      sourcePath,
      destDir,
    });
  },

  async resizeWindow(_width: number, _height: number): Promise<void> {
    // Tauri doesn't have a direct resize-window command yet
    // This would need the window plugin
  },

  async readDirectoryTree(dirPath: string): Promise<TreeNode[]> {
    return invoke<TreeNode[]>('read_directory_tree', { dirPath });
  },

  async createFolder(
    parentPath: string,
    folderName: string,
  ): Promise<TreeNode> {
    return invoke<TreeNode>('create_folder', { parentPath, folderName });
  },

  async listDailyNotes(folderPath: string): Promise<string[]> {
    return invoke<string[]>('list_daily_notes', { folderPath });
  },

  async createDailyNoteForDate(
    folderPath: string,
    dateStr: string,
  ): Promise<NoteFile> {
    return invoke<NoteFile>('create_daily_note_for_date', {
      folderPath,
      dateStr,
    });
  },

  async createDailyNote(folderPath: string): Promise<NoteFile> {
    return invoke<NoteFile>('create_daily_note', { folderPath });
  },

  async deleteFolder(folderPath: string): Promise<boolean> {
    return invoke<boolean>('delete_folder', { folderPath });
  },

  async renameFolder(oldPath: string, newName: string): Promise<TreeNode> {
    return invoke<TreeNode>('rename_folder', { oldPath, newName });
  },

  async gitCheck(folderPath: string): Promise<boolean> {
    return invoke<boolean>('git_check', { folderPath });
  },

  async gitInit(folderPath: string): Promise<boolean> {
    return invoke<boolean>('git_init', { folderPath });
  },

  async gitStatus(folderPath: string): Promise<GitStatusResult> {
    const result = await invoke<GitStatusResult>('git_status', { folderPath });
    return toCamel(result);
  },

  async gitAdd(folderPath: string, files: string[]): Promise<boolean> {
    return invoke<boolean>('git_add', { folderPath, files });
  },

  async gitUnstage(folderPath: string, files: string[]): Promise<boolean> {
    return invoke<boolean>('git_unstage', { folderPath, files });
  },

  async gitCommit(folderPath: string, message: string): Promise<boolean> {
    return invoke<boolean>('git_commit', { folderPath, message });
  },

  async gitPush(folderPath: string): Promise<boolean | { error: string }> {
    return invoke<boolean | { error: string }>('git_push', { folderPath });
  },

  async gitPull(folderPath: string): Promise<boolean> {
    return invoke<boolean>('git_pull', { folderPath });
  },

  async gitAddRemote(folderPath: string, url: string): Promise<boolean> {
    return invoke<boolean>('git_add_remote', { folderPath, url });
  },

  async gitDiff(
    folderPath: string,
    file: string,
    staged?: boolean,
  ): Promise<string> {
    return invoke<string>('git_diff', { folderPath, file, staged });
  },
};
