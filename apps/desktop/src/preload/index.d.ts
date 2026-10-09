import { ElectronAPI } from '@electron-toolkit/preload';

export interface NoteMeta {
  id: string;
  title: string;
  folderId: string | null;
  updatedAt: number;
}

export interface Note extends NoteMeta {
  content: string;
  createdAt: number;
}

export interface FolderMeta {
  id: string;
  name: string;
  parentId: string | null;
}

export interface Folder extends FolderMeta {
  createdAt: number;
  updatedAt: number;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

/** `sync:tags-changed` のペイロード。関連ノートはチップ表示の更新に使う。 */
export interface SyncTagsChangedPayload {
  noteIds: string[];
}

type TreeItemBase = { id: string; name: string };
export type TreeItem =
  | (TreeItemBase & {
      type: 'folder';
      parentId: string | null;
      children: TreeItem[];
    })
  | (TreeItemBase & {
      type: 'note';
      title: string;
      folderId: string | null;
      updatedAt: number;
    });

export interface SearchResult {
  id: string;
  title: string;
  folderId: string | null;
  snippet: string;
}

export interface EditorTab {
  id: string;
  type: 'note';
  note: NoteMeta;
  content: string;
  /** 外部（vault）変更で内容が置き換えられた回数（Editor 再マウントと自動保存抑止に使う）。 */
  syncVersion?: number;
}

export interface DailyNoteEntry {
  date: string;
  noteId: string;
}

export interface ImportSummary {
  imported: number;
  skipped: number;
  failed: number;
  errors: string[];
}

export interface ExportSummary {
  exported: number;
  skipped: number;
  errors: string[];
}

/** ゴミ箱一覧のノート（削除済みかつ purged でないもの）。 */
export interface TrashedNote {
  id: string;
  folderId: string | null;
  title: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number;
}

export type ViewMode = 'editor' | 'split' | 'preview';

export interface SettingsFont {
  ui: string;
  editor: string;
  size: number;
}

export interface SettingsTrash {
  retentionDays: number;
}

export interface SettingsVault {
  path: string | null;
}

export interface AppSettings {
  themeId: string;
  disabledPlugins: string[];
  fontSettings: SettingsFont;
  keymap: Record<string, string>;
  trash: SettingsTrash;
  vault: SettingsVault;
}

// ---- sync (M2.3) ----

import type { AuthUser, SyncState, SyncStatus } from '@note-app/sync-contract';

export type { AuthUser, SyncState, SyncStatus };

// ---- auth (Better Auth electron bridges, exposed by @better-auth/electron) ----

/** `api.signIn`（アプリ内 Email+Password ログイン）の結果。 */
export interface SignInResult {
  ok: boolean;
  user?: AuthUser;
  error?: string;
}

export interface ElectronAuthBridges {
  getUser: () => Promise<AuthUser | null>;
  requestAuth: (options?: { provider?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  authenticate: (data: { token: string }) => Promise<void>;
  onAuthenticated: (callback: (user: AuthUser) => void) => () => void;
  onUserUpdated: (callback: (user: AuthUser | null) => void) => () => void;
  onAuthError: (callback: (error: unknown) => void) => () => void;
}

declare global {
  interface Window {
    electron: ElectronAPI;
    api: {
      readSettings: () => Promise<AppSettings>;
      updateSettings: (
        partial: Record<string, unknown>,
      ) => Promise<AppSettings>;
      getTree: () => Promise<TreeItem[]>;
      createNote: (input?: {
        title?: string;
        folderId?: string | null;
      }) => Promise<Note>;
      readNote: (id: string) => Promise<Note | null>;
      saveNote: (id: string, content: string) => Promise<Note | null>;
      renameNote: (id: string, title: string) => Promise<Note | null>;
      deleteNote: (id: string) => Promise<boolean>;
      createFolder: (input?: {
        name?: string;
        parentId?: string | null;
      }) => Promise<Folder>;
      renameFolder: (id: string, name: string) => Promise<Folder | null>;
      deleteFolder: (id: string) => Promise<string[]>;
      listTags: () => Promise<Tag[]>;
      createTag: (name: string) => Promise<Tag>;
      renameTag: (id: string, name: string) => Promise<Tag | null>;
      deleteTag: (id: string) => Promise<void>;
      getNoteTags: (noteId: string) => Promise<Tag[]>;
      setNoteTags: (noteId: string, tagIds: string[]) => Promise<Tag[]>;
      listNotesByTag: (tagIds: string[]) => Promise<NoteMeta[]>;
      searchNotes: (query: string) => Promise<SearchResult[]>;
      listTrashedNotes: () => Promise<TrashedNote[]>;
      restoreTrashedNote: (id: string) => Promise<Note | null>;
      purgeTrashedNote: (id: string) => Promise<boolean>;
      purgeAllTrashed: () => Promise<number>;
      listDailyNotes: () => Promise<string[]>;
      getOrCreateDailyNote: (dateStr?: string) => Promise<{
        note: Note;
        created: boolean;
      }>;
      importMarkdown: () => Promise<ImportSummary | null>;
      exportMarkdown: () => Promise<ExportSummary | null>;
      resizeWindow: (width: number, height: number) => Promise<void>;
      // vault
      getVault: () => Promise<{ path: string | null }>;
      chooseVault: () => Promise<{ path: string } | null>;
      onVaultChanged: (callback: (relPaths: string[]) => void) => () => void;
      // sync / auth
      getSyncStatus: () => Promise<SyncStatus>;
      pullNow: () => Promise<SyncStatus>;
      signIn: (input: {
        email: string;
        password: string;
      }) => Promise<SignInResult>;
      notifyAuthChanged: (user: AuthUser | null) => Promise<void>;
      onSyncStatus: (callback: (status: SyncStatus) => void) => () => void;
      onSyncSettingsChanged: (
        callback: (settings: AppSettings) => void,
      ) => () => void;
      onSyncNotesChanged: (callback: (noteIds: string[]) => void) => () => void;
      onSyncTagsChanged: (
        callback: (payload: SyncTagsChangedPayload) => void,
      ) => () => void;
    };
    // Better Auth electron bridges (exposed directly on window by
    // setupRenderer in preload)
    getUser: ElectronAuthBridges['getUser'];
    requestAuth: ElectronAuthBridges['requestAuth'];
    signOut: ElectronAuthBridges['signOut'];
    authenticate: ElectronAuthBridges['authenticate'];
    onAuthenticated: ElectronAuthBridges['onAuthenticated'];
    onUserUpdated: ElectronAuthBridges['onUserUpdated'];
    onAuthError: ElectronAuthBridges['onAuthError'];
  }
}
