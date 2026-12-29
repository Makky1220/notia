import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { electronAPI } from '@electron-toolkit/preload';
import type {
  AttachImageInput,
  AttachImageResult,
  PickImagesResult,
} from '#shared/image';
import type { UpdateStatus } from '#shared/update-status';
import {
  WINDOW_CONTROLS_CHANNELS,
  type WindowControlsApi,
} from '#shared/window-controls';

// Custom APIs for renderer
const api = {
  /** 実行中のプラットフォーム（UI の対応可否判定に使う）。 */
  platform: process.platform,
  readSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Record<string, unknown>) =>
    ipcRenderer.invoke('settings:set', partial),
  getTree: () => ipcRenderer.invoke('tree:get'),
  getGraph: () => ipcRenderer.invoke('graph:get'),
  createNote: (input?: { title?: string; folderId?: string | null }) =>
    ipcRenderer.invoke('note:create', input),
  readNote: (id: string) => ipcRenderer.invoke('note:read', id),
  getNotePaths: () => ipcRenderer.invoke('note:paths'),
  saveNote: (id: string, content: string) =>
    ipcRenderer.invoke('note:save', id, content),
  renameNote: (id: string, title: string) =>
    ipcRenderer.invoke('note:rename', id, title),
  moveNote: (id: string, folderId: string | null) =>
    ipcRenderer.invoke('note:move', id, folderId),
  deleteNote: (id: string) => ipcRenderer.invoke('note:delete', id),
  createFolder: (input?: { name?: string; parentId?: string | null }) =>
    ipcRenderer.invoke('folder:create', input),
  renameFolder: (id: string, name: string) =>
    ipcRenderer.invoke('folder:rename', id, name),
  deleteFolder: (id: string) => ipcRenderer.invoke('folder:delete', id),
  listTags: () => ipcRenderer.invoke('tags:list'),
  createTag: (name: string) => ipcRenderer.invoke('tags:create', name),
  addNoteTag: (noteId: string, name: string) =>
    ipcRenderer.invoke('tags:add-to-note', noteId, name),
  removeNoteTag: (noteId: string, tagId: string) =>
    ipcRenderer.invoke('tags:remove-from-note', noteId, tagId),
  renameTag: (id: string, name: string) =>
    ipcRenderer.invoke('tags:rename', id, name),
  deleteTag: (id: string) => ipcRenderer.invoke('tags:delete', id),
  getNoteTags: (noteId: string) =>
    ipcRenderer.invoke('tags:get-note-tags', noteId),
  setNoteTags: (noteId: string, tagIds: string[]) =>
    ipcRenderer.invoke('tags:set-note-tags', noteId, tagIds),
  setTagColor: (id: string, name: string, color: string | null) =>
    ipcRenderer.invoke('tags:set-color', id, name, color),
  reorderTags: (ordered: { id: string; name: string }[]) =>
    ipcRenderer.invoke('tags:reorder', ordered),
  listNotesByTag: (tagIds: string[], mode: string) =>
    ipcRenderer.invoke('tags:list-notes', tagIds, mode),
  listUntaggedNotes: () => ipcRenderer.invoke('tags:list-untagged'),
  searchNotes: (query: string) => ipcRenderer.invoke('notes:search', query),
  listTrashedNotes: () => ipcRenderer.invoke('trash:list'),
  restoreTrashedNote: (id: string) => ipcRenderer.invoke('trash:restore', id),
  purgeTrashedNote: (id: string) => ipcRenderer.invoke('trash:purge', id),
  purgeAllTrashed: () => ipcRenderer.invoke('trash:purge-all'),
  listDailyNotes: () => ipcRenderer.invoke('daily:list'),
  getOrCreateDailyNote: (dateStr?: string) =>
    ipcRenderer.invoke('daily:get-or-create', dateStr),
  listTemplates: () => ipcRenderer.invoke('templates:list'),
  readTemplate: (filename: string) =>
    ipcRenderer.invoke('templates:read', filename),
  importMarkdown: () => ipcRenderer.invoke('import:markdown'),
  exportMarkdown: () => ipcRenderer.invoke('export:markdown'),
  attachImage: (input: AttachImageInput): Promise<AttachImageResult> =>
    ipcRenderer.invoke('image:attach', input),
  pickImages: (): Promise<PickImagesResult | null> =>
    ipcRenderer.invoke('image:pick'),
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
  resizeWindow: (width: number, height: number) =>
    ipcRenderer.invoke('resize-window', width, height),

  // ---- window controls (custom title bar on Windows/Linux) ----
  windowControls: {
    minimize: () => ipcRenderer.invoke(WINDOW_CONTROLS_CHANNELS.minimize),
    toggleMaximize: () =>
      ipcRenderer.invoke(WINDOW_CONTROLS_CHANNELS.toggleMaximize),
    close: () => ipcRenderer.invoke(WINDOW_CONTROLS_CHANNELS.close),
    isMaximized: () => ipcRenderer.invoke(WINDOW_CONTROLS_CHANNELS.isMaximized),
    onMaximizedChange: (callback: (maximized: boolean) => void) => {
      const listener = (_event: unknown, maximized: boolean): void => {
        callback(maximized);
      };
      ipcRenderer.on(WINDOW_CONTROLS_CHANNELS.maximizedChanged, listener);
      return () =>
        ipcRenderer.removeListener(
          WINDOW_CONTROLS_CHANNELS.maximizedChanged,
          listener,
        );
    },
  } satisfies WindowControlsApi,

  openSettingsWindow: () => ipcRenderer.invoke('open-settings-window'),

  // ---- updates (auto-updater via GitHub Releases) ----
  getAppVersion: () => ipcRenderer.invoke('app:getVersion') as Promise<string>,
  checkForUpdates: () =>
    ipcRenderer.invoke('updater:check') as Promise<UpdateStatus>,
  installUpdate: () =>
    ipcRenderer.invoke('updater:install') as Promise<{
      ok: boolean;
      error?: string;
    }>,
  onUpdateStatus: (callback: (status: UpdateStatus) => void) => {
    const listener = (_event: unknown, status: UpdateStatus) => {
      callback(status);
    };
    ipcRenderer.on('update:status', listener);
    return () => ipcRenderer.removeListener('update:status', listener);
  },

  // ---- git (vault change management) ----
  gitStatus: () => ipcRenderer.invoke('git:status'),
  gitLog: (limit?: number) => ipcRenderer.invoke('git:log', limit),
  gitDiff: (path?: string, cached = false) =>
    ipcRenderer.invoke('git:diff', path, cached),
  gitCommit: (message: string) => ipcRenderer.invoke('git:commit', message),
  gitStage: (path: string) => ipcRenderer.invoke('git:stage', path),
  gitUnstage: (path: string) => ipcRenderer.invoke('git:unstage', path),
  gitDiscard: (path: string) => ipcRenderer.invoke('git:discard', path),

  onSettingsChanged: (callback: (settings: unknown) => void) => {
    const listener = (_event: unknown, settings: unknown) => {
      callback(settings);
    };
    ipcRenderer.on('settings:changed', listener);
    return () => ipcRenderer.removeListener('settings:changed', listener);
  },

  // ---- vault (local .md store) ----
  getVault: () => ipcRenderer.invoke('vault:get'),
  chooseVault: () => ipcRenderer.invoke('vault:choose'),
  onVaultChanged: (callback: (relPaths: string[]) => void) => {
    const listener = (_event: unknown, relPaths: string[]): void =>
      callback(relPaths);
    ipcRenderer.on('vault:changed', listener);
    return () => ipcRenderer.removeListener('vault:changed', listener);
  },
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
