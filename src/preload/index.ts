import { contextBridge, ipcRenderer } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';

// Custom APIs for renderer
const api = {
  readSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Record<string, unknown>) =>
    ipcRenderer.invoke('settings:set', partial),
  getTree: () => ipcRenderer.invoke('tree:get'),
  createNote: (input?: { title?: string; folderId?: string | null }) =>
    ipcRenderer.invoke('note:create', input),
  readNote: (id: string) => ipcRenderer.invoke('note:read', id),
  saveNote: (id: string, content: string) =>
    ipcRenderer.invoke('note:save', id, content),
  renameNote: (id: string, title: string) =>
    ipcRenderer.invoke('note:rename', id, title),
  deleteNote: (id: string) => ipcRenderer.invoke('note:delete', id),
  createFolder: (input?: { name?: string; parentId?: string | null }) =>
    ipcRenderer.invoke('folder:create', input),
  renameFolder: (id: string, name: string) =>
    ipcRenderer.invoke('folder:rename', id, name),
  deleteFolder: (id: string) => ipcRenderer.invoke('folder:delete', id),
  searchNotes: (query: string) => ipcRenderer.invoke('notes:search', query),
  listDailyNotes: () => ipcRenderer.invoke('daily:list'),
  getOrCreateDailyNote: (dateStr?: string) =>
    ipcRenderer.invoke('daily:get-or-create', dateStr),
  importMarkdown: () => ipcRenderer.invoke('import:markdown'),
  exportMarkdown: () => ipcRenderer.invoke('export:markdown'),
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
