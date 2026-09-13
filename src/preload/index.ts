import { contextBridge, ipcRenderer } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';

// Custom APIs for renderer
const api = {
  readSettings: () => ipcRenderer.invoke('read-settings'),
  updateSettings: (partial: Record<string, unknown>) =>
    ipcRenderer.invoke('update-settings', partial),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  importNotes: (folderPath: string) =>
    ipcRenderer.invoke('import-notes', folderPath),
  readTree: () => ipcRenderer.invoke('read-tree'),
  readNote: (id: number) => ipcRenderer.invoke('read-note', id),
  createNote: (folderId: number | null, title: string) =>
    ipcRenderer.invoke('create-note', folderId, title),
  saveNote: (id: number, content: string) =>
    ipcRenderer.invoke('save-note', id, content),
  renameNote: (id: number, title: string) =>
    ipcRenderer.invoke('rename-note', id, title),
  deleteNote: (id: number) => ipcRenderer.invoke('delete-note', id),
  createFolder: (parentId: number | null, name: string) =>
    ipcRenderer.invoke('create-folder', name, parentId),
  renameFolder: (id: number, name: string) =>
    ipcRenderer.invoke('rename-folder', id, name),
  deleteFolder: (id: number) => ipcRenderer.invoke('delete-folder', id),
  listDailyNotes: () => ipcRenderer.invoke('list-daily-notes'),
  createDailyNote: (dateStr: string) =>
    ipcRenderer.invoke('create-daily-note', dateStr),
  syncNow: () => ipcRenderer.invoke('sync-now'),
  getSyncStatus: () => ipcRenderer.invoke('get-sync-status'),
  resizeWindow: (width: number, height: number) =>
    ipcRenderer.invoke('resize-window', width, height),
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
