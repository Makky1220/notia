import { contextBridge, ipcRenderer } from 'electron';

const api = {
  readSettings: () => ipcRenderer.invoke('settings:read'),
  updateSettings: (partial: Record<string, unknown>) =>
    ipcRenderer.invoke('settings:update', partial),
};

contextBridge.exposeInMainWorld('api', api);
