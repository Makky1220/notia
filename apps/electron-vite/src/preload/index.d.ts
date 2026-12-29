import { ElectronAPI } from '@electron-toolkit/preload';
import type {
  AttachImageInput,
  AttachImageResult,
  PickImagesResult,
} from '#shared/image';
import type { GraphSettings } from '#shared/graph-settings';
import type { Locale } from '#shared/locale';
import type { TagColor, TagFilterMode, TagSummary } from '#shared/tag-meta';
import type { UpdateStatus } from '#shared/update-status';
import type { WindowControlsApi } from '#shared/window-controls';

export type { TagColor, TagFilterMode, TagSummary } from '#shared/tag-meta';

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

/** ドラッグ転送用: ノート id と vault 内ファイルの絶対パス。 */
export interface NotePath {
  id: string;
  path: string;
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

export interface AddTagToNoteResult {
  tags: Tag[];
  added: boolean;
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

/** グラフの 1 ノート（main の `GraphNode` と対応）。 */
export interface GraphNode {
  id: string;
  title: string;
  folderId: string | null;
  updatedAt: number;
  degree: number;
}

/** グラフの 1 エッジ（無向・一意ペア）。 */
export interface GraphEdge {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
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

export interface TemplateMeta {
  name: string;
  filename: string;
  content: string;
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

/** One file's status as reported by `git status --porcelain`. */
export interface GitFileStatus {
  path: string;
  xy: string;
  staged: boolean;
  modified: boolean;
  added: boolean;
  deleted: boolean;
  untracked: boolean;
  renamed: boolean;
  copied: boolean;
  typechanged: boolean;
  unmerged: boolean;
  untrackedOrIgnored?: 'untracked' | 'ignored';
}

/** One commit entry from `git log`. */
export interface GitCommit {
  hash: string;
  shortHash: string;
  subject: string;
  authorName: string;
  authorEmail: string;
  date: string;
}

export interface GitCommitResult {
  committed: boolean;
  hash?: string;
}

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

export interface SettingsAppearance {
  transparentBackground: boolean;
}

export interface SettingsEditor {
  livePreview: boolean;
  vimMode: boolean;
}

export interface AppSettings {
  /** UI language. 'ja' or 'en'. */
  locale: Locale;
  themeId: string;
  disabledPlugins: string[];
  fontSettings: SettingsFont;
  keymap: Record<string, string>;
  trash: SettingsTrash;
  vault: SettingsVault;
  appearance: SettingsAppearance;
  editor: SettingsEditor;
  graph: GraphSettings;
}

declare global {
  interface Window {
    electron: ElectronAPI;
    api: {
      /** 実行中のプラットフォーム（UI の対応可否判定に使う）。 */
      platform: NodeJS.Platform;
      readSettings: () => Promise<AppSettings>;
      updateSettings: (
        partial: Record<string, unknown>,
      ) => Promise<AppSettings>;
      getTree: () => Promise<TreeItem[]>;
      getGraph: () => Promise<GraphData>;
      createNote: (input?: {
        title?: string;
        folderId?: string | null;
        content?: string;
      }) => Promise<Note>;
      readNote: (id: string) => Promise<Note | null>;
      getNotePaths: () => Promise<NotePath[]>;
      saveNote: (id: string, content: string) => Promise<Note | null>;
      renameNote: (id: string, title: string) => Promise<Note | null>;
      moveNote: (id: string, folderId: string | null) => Promise<Note | null>;
      deleteNote: (id: string) => Promise<boolean>;
      createFolder: (input?: {
        name?: string;
        parentId?: string | null;
      }) => Promise<Folder>;
      renameFolder: (id: string, name: string) => Promise<Folder | null>;
      deleteFolder: (id: string) => Promise<string[]>;
      listTags: () => Promise<TagSummary[]>;
      createTag: (name: string) => Promise<Tag>;
      addNoteTag: (noteId: string, name: string) => Promise<AddTagToNoteResult>;
      removeNoteTag: (noteId: string, tagId: string) => Promise<Tag[]>;
      renameTag: (id: string, name: string) => Promise<Tag | null>;
      deleteTag: (id: string) => Promise<void>;
      getNoteTags: (noteId: string) => Promise<Tag[]>;
      setNoteTags: (noteId: string, tagIds: string[]) => Promise<Tag[]>;
      setTagColor: (
        id: string,
        name: string,
        color: TagColor | null,
      ) => Promise<TagSummary[]>;
      reorderTags: (
        ordered: { id: string; name: string }[],
      ) => Promise<TagSummary[]>;
      listNotesByTag: (
        tagIds: string[],
        mode: TagFilterMode,
      ) => Promise<NoteMeta[]>;
      listUntaggedNotes: () => Promise<NoteMeta[]>;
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
      listTemplates: () => Promise<TemplateMeta[]>;
      readTemplate: (filename: string) => Promise<string | null>;
      importMarkdown: () => Promise<ImportSummary | null>;
      exportMarkdown: () => Promise<ExportSummary | null>;
      attachImage: (input: AttachImageInput) => Promise<AttachImageResult>;
      pickImages: () => Promise<PickImagesResult | null>;
      getPathForFile: (file: File) => string;
      resizeWindow: (width: number, height: number) => Promise<void>;
      windowControls: WindowControlsApi;
      openSettingsWindow: () => Promise<void>;
      // updates (auto-updater via GitHub Releases)
      getAppVersion: () => Promise<string>;
      checkForUpdates: () => Promise<UpdateStatus>;
      installUpdate: () => Promise<{ ok: boolean; error?: string }>;
      onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void;
      // git (vault change management)
      gitStatus: () => Promise<GitFileStatus[]>;
      gitLog: (limit?: number) => Promise<GitCommit[]>;
      gitDiff: (path?: string, cached?: boolean) => Promise<string>;
      gitCommit: (message: string) => Promise<GitCommitResult>;
      gitStage: (path: string) => Promise<void>;
      gitUnstage: (path: string) => Promise<void>;
      gitDiscard: (path: string) => Promise<void>;
      onSettingsChanged: (callback: (settings: unknown) => void) => () => void;
      // vault
      getVault: () => Promise<{
        path: string | null;
        gitEnabled: boolean;
      }>;
      chooseVault: () => Promise<{
        path: string;
        gitEnabled: boolean;
      } | null>;
      onVaultChanged: (callback: (relPaths: string[]) => void) => () => void;
    };
  }
}
