import { contextBridge, ipcRenderer } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';

// Custom APIs for renderer
const api = {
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
  createFolder: (parentPath: string, folderName: string) =>
    ipcRenderer.invoke('create-folder', parentPath, folderName),
  createDailyNote: (folderPath: string) =>
    ipcRenderer.invoke('create-daily-note', folderPath),
  deleteFolder: (folderPath: string) =>
    ipcRenderer.invoke('delete-folder', folderPath),
  renameFolder: (oldPath: string, newName: string) =>
    ipcRenderer.invoke('rename-folder', oldPath, newName),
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
