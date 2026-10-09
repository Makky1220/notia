import { contextBridge, ipcRenderer } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';
import { setupRenderer } from '@better-auth/electron/preload';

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
  listTags: () => ipcRenderer.invoke('tags:list'),
  createTag: (name: string) => ipcRenderer.invoke('tags:create', name),
  renameTag: (id: string, name: string) =>
    ipcRenderer.invoke('tags:rename', id, name),
  deleteTag: (id: string) => ipcRenderer.invoke('tags:delete', id),
  getNoteTags: (noteId: string) =>
    ipcRenderer.invoke('tags:get-note-tags', noteId),
  setNoteTags: (noteId: string, tagIds: string[]) =>
    ipcRenderer.invoke('tags:set-note-tags', noteId, tagIds),
  listNotesByTag: (tagIds: string[]) =>
    ipcRenderer.invoke('tags:list-notes', tagIds),
  searchNotes: (query: string) => ipcRenderer.invoke('notes:search', query),
  listTrashedNotes: () => ipcRenderer.invoke('trash:list'),
  restoreTrashedNote: (id: string) => ipcRenderer.invoke('trash:restore', id),
  purgeTrashedNote: (id: string) => ipcRenderer.invoke('trash:purge', id),
  purgeAllTrashed: () => ipcRenderer.invoke('trash:purge-all'),
  listDailyNotes: () => ipcRenderer.invoke('daily:list'),
  getOrCreateDailyNote: (dateStr?: string) =>
    ipcRenderer.invoke('daily:get-or-create', dateStr),
  importMarkdown: () => ipcRenderer.invoke('import:markdown'),
  exportMarkdown: () => ipcRenderer.invoke('export:markdown'),
  resizeWindow: (width: number, height: number) =>
    ipcRenderer.invoke('resize-window', width, height),

  // ---- vault (local .md store) ----
  getVault: () => ipcRenderer.invoke('vault:get'),
  chooseVault: () => ipcRenderer.invoke('vault:choose'),
  onVaultChanged: (callback: (relPaths: string[]) => void) => {
    const listener = (_event: unknown, relPaths: string[]): void =>
      callback(relPaths);
    ipcRenderer.on('vault:changed', listener);
    return () => ipcRenderer.removeListener('vault:changed', listener);
  },

  // ---- sync / auth (M2.3) ----
  getSyncStatus: () => ipcRenderer.invoke('sync:get-status'),
  pullNow: () => ipcRenderer.invoke('sync:pull'),
  signIn: (input: { email: string; password: string }) =>
    ipcRenderer.invoke('auth:sign-in', input),
  notifyAuthChanged: (user: unknown) =>
    ipcRenderer.invoke('auth:user-changed', user),
  onSyncStatus: (callback: (status: unknown) => void) => {
    const listener = (_event: unknown, status: unknown): void =>
      callback(status);
    ipcRenderer.on('sync:status', listener);
    return () => ipcRenderer.removeListener('sync:status', listener);
  },
  onSyncSettingsChanged: (callback: (settings: unknown) => void) => {
    const listener = (_event: unknown, settings: unknown): void =>
      callback(settings);
    ipcRenderer.on('sync:settings-changed', listener);
    return () => ipcRenderer.removeListener('sync:settings-changed', listener);
  },
  onSyncNotesChanged: (callback: (noteIds: unknown) => void) => {
    const listener = (_event: unknown, noteIds: unknown): void =>
      callback(noteIds);
    ipcRenderer.on('sync:notes-changed', listener);
    return () => ipcRenderer.removeListener('sync:notes-changed', listener);
  },
  onSyncTagsChanged: (callback: (payload: unknown) => void) => {
    const listener = (_event: unknown, payload: unknown): void =>
      callback(payload);
    ipcRenderer.on('sync:tags-changed', listener);
    return () => ipcRenderer.removeListener('sync:tags-changed', listener);
  },
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI);
    contextBridge.exposeInMainWorld('api', api);
    setupRenderer();
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI;
  // @ts-ignore (define in dts)
  window.api = api;
  setupRenderer();
}
