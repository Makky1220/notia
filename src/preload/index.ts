import { contextBridge, ipcRenderer } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';

// Custom APIs for renderer
const api = {
  readSettings: () => ipcRenderer.invoke('read-settings'),
  updateSettings: (partial: Record<string, unknown>) =>
    ipcRenderer.invoke('update-settings', partial),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  readNote: (path: string) => ipcRenderer.invoke('read-note', path),
  createNote: (folderPath: string, title: string) =>
    ipcRenderer.invoke('create-note', folderPath, title),
  saveNote: (path: string, content: string) =>
    ipcRenderer.invoke('save-note', path, content),
  deleteNote: (path: string) => ipcRenderer.invoke('delete-note', path),
  renameNote: (oldPath: string, newPath: string) =>
    ipcRenderer.invoke('rename-note', oldPath, newPath),
  resizeWindow: (width: number, height: number) =>
    ipcRenderer.invoke('resize-window', width, height),
  readDirectoryTree: (dirPath: string) =>
    ipcRenderer.invoke('read-directory-tree', dirPath),
  searchNotes: (folderPath: string, query: string) =>
    ipcRenderer.invoke('search-notes', folderPath, query),
  createFolder: (parentPath: string, folderName: string) =>
    ipcRenderer.invoke('create-folder', parentPath, folderName),
  listDailyNotes: (folderPath: string) =>
    ipcRenderer.invoke('list-daily-notes', folderPath),
  createDailyNoteForDate: (folderPath: string, dateStr: string) =>
    ipcRenderer.invoke('create-daily-note-for-date', folderPath, dateStr),
  createDailyNote: (folderPath: string) =>
    ipcRenderer.invoke('create-daily-note', folderPath),
  deleteFolder: (folderPath: string) =>
    ipcRenderer.invoke('delete-folder', folderPath),
  renameFolder: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('rename-folder', oldPath, newName),
  gitCheck: (folderPath: string) => ipcRenderer.invoke('git-check', folderPath),
  gitInit: (folderPath: string) => ipcRenderer.invoke('git-init', folderPath),
  gitStatus: (folderPath: string) =>
    ipcRenderer.invoke('git-status', folderPath),
  gitAdd: (folderPath: string, files: string[]) =>
    ipcRenderer.invoke('git-add', folderPath, files),
  gitUnstage: (folderPath: string, files: string[]) =>
    ipcRenderer.invoke('git-unstage', folderPath, files),
  gitCommit: (folderPath: string, message: string) =>
    ipcRenderer.invoke('git-commit', folderPath, message),
  gitPush: (folderPath: string) => ipcRenderer.invoke('git-push', folderPath),
  gitPull: (folderPath: string) => ipcRenderer.invoke('git-pull', folderPath),
  gitAddRemote: (folderPath: string, url: string) =>
    ipcRenderer.invoke('git-add-remote', folderPath, url),
  gitDiff: (folderPath: string, file: string, staged?: boolean) =>
    ipcRenderer.invoke('git-diff', folderPath, file, staged),
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI);
    contextBridge.exposeInMainWorld('api', api);
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI;
  // @ts-ignore (define in dts)
  window.api = api;
}
