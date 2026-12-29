import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { Header } from './components/layout/Header';
import { MarkdownEditor } from './components/editor/MarkdownEditor';
import { GraphView } from './components/graph/GraphView';
import { NoteSidebar } from './components/layout/NoteSidebar';
import { Button, CommandPalette, type Command } from '@notia/ui';
import { TemplateSelector } from './components/ui/TemplateSelector';
import { buildCommandRegistry } from '#renderer/lib/command-registry';
import {
  applyFontSettings,
  DEFAULT_FONT_SETTINGS,
  type FontSettings,
} from './lib/fonts';
import {
  applyTheme,
  applyTransparentBackground,
  configurePluginPersistence,
  hydrateDisabledPlugins,
  isPluginEnabled,
} from './plugins';
import { getOsThemeId, observeOsTheme, type OsThemeId } from './lib/os-theme';
import { isBuiltinTheme, resolveEffectiveThemeId } from './lib/builtin-themes';
import {
  type AddTagToNoteResult,
  type AppSettings,
  type GraphData,
  type GitCommit,
  type GitFileStatus,
  type Note,
  type NoteMeta,
  type SearchResult,
  type Tag,
  type TagSummary,
  type TemplateMeta,
  type TrashedNote,
  type TreeItem,
} from '#preload/index.d';
import type { TagColor, TagFilterMode } from '#shared/tag-meta';
import type { UpdateStatus } from '#shared/update-status';
import { GitView } from './components/git';
import type { Locale } from '#shared/locale';
import { resolveKeymap } from '#shared/keymap';
import {
  DEFAULT_GRAPH_SETTINGS,
  type GraphSettings,
} from '#shared/graph-settings';
import { type EditorView } from '@codemirror/view';

import { useKeymapDispatcher } from './hooks/useKeymapDispatcher';
import { useWindowMaximized } from './hooks/useWindowMaximized';
import {
  blockquote,
  bold,
  bulletList,
  codeBlock,
  insertLink,
  italic,
  orderedList,
  strikethrough,
} from './lib/markdown-commands';
import { insertImages } from '#renderer/lib/image-insert';
import { externalContentAction } from '#renderer/lib/external-note-sync';
import { createTranslator } from './lib/i18n';
import { getDictionary } from './locales';
import {
  intersectTagNotes,
  type TagSortMode,
  type TagViewNote,
} from './lib/tag-view';
import { getBuiltinTemplates } from './templates';

type ViewMode = 'editor' | 'split' | 'preview';
type SidebarTab = 'file' | 'calendar' | 'trash' | 'git';
type MainView = 'note' | 'graph';
interface DailyNoteEntry {
  date: string;
  noteId: string;
}

const DAILY_TITLE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Sidebar resize bounds (px). Width is session-only and not persisted. */
const SIDEBAR_MIN_WIDTH = 200;
const SIDEBAR_MAX_WIDTH = 420;
const SIDEBAR_DEFAULT_WIDTH = 256;
/** ノート一覧下部のタグセクションの開閉状態（localStorage、既定は折り畳み）。 */
const TAGS_PANEL_COLLAPSED_KEY = 'notia.tagsPanel.collapsed';

function readTagsPanelCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(TAGS_PANEL_COLLAPSED_KEY);
    return stored === null ? true : stored === '1';
  } catch {
    return true;
  }
}

function clampSidebarWidth(width: number): number {
  return Math.min(
    SIDEBAR_MAX_WIDTH,
    Math.max(SIDEBAR_MIN_WIDTH, Math.round(width)),
  );
}

function collectDailyNotes(tree: TreeItem[]): DailyNoteEntry[] {
  const dailyRoot = tree.find(
    (node) =>
      node.type === 'folder' && node.name === 'daily' && node.parentId === null,
  );
  if (!dailyRoot || dailyRoot.type !== 'folder') return [];
  const entries: DailyNoteEntry[] = [];
  const walk = (items: TreeItem[]): void => {
    for (const item of items) {
      if (
        item.type === 'note' &&
        DAILY_TITLE_RE.test(item.title) &&
        item.folderId === dailyRoot.id
      ) {
        entries.push({ date: item.title, noteId: item.id });
      } else if (item.type === 'folder') {
        walk(item.children);
      }
    }
  };
  walk(dailyRoot.children);
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

function findDailyFolderId(tree: TreeItem[]): string | null {
  const root = tree.find(
    (node) =>
      node.type === 'folder' && node.name === 'daily' && node.parentId === null,
  );
  return root && root.type === 'folder' ? root.id : null;
}

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT_WIDTH);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('file');
  const [isTagsCollapsed, setIsTagsCollapsed] = useState<boolean>(
    readTagsPanelCollapsed,
  );
  const [gitEnabled, setGitEnabled] = useState(false);
  const gitEnabledRef = useRef(gitEnabled);
  useEffect(() => {
    gitEnabledRef.current = gitEnabled;
  }, [gitEnabled]);
  const [gitStatusList, setGitStatusList] = useState<GitFileStatus[]>([]);
  const gitStatusListRef = useRef(gitStatusList);
  useEffect(() => {
    gitStatusListRef.current = gitStatusList;
  }, [gitStatusList]);
  const [gitLogList, setGitLogList] = useState<GitCommit[]>([]);
  const [gitDiff, setGitDiff] = useState<string | null>(null);
  const [gitSelectedFile, setGitSelectedFile] = useState<string | null>(null);
  const [gitCommitMessage, setGitCommitMessage] = useState('');
  const [isGitCommitting, setIsGitCommitting] = useState(false);
  useEffect(() => {
    try {
      window.localStorage.setItem(
        TAGS_PANEL_COLLAPSED_KEY,
        isTagsCollapsed ? '1' : '0',
      );
    } catch {
      // localStorage が使えない環境では保存しない
    }
  }, [isTagsCollapsed]);
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [mainView, setMainView] = useState<MainView>('note');
  const isMaximized = useWindowMaximized();
  const [graphData, setGraphData] = useState<GraphData>({
    nodes: [],
    edges: [],
  });
  const [tree, setTree] = useState<TreeItem[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [activeNoteContent, setActiveNoteContent] = useState('');
  // ノート ID → 最後に保存へ成功した内容。vault 監視のエコーと
  // 未保存の編集を区別するために使う（詳細は external-note-sync.ts）。
  const savedContentsRef = useRef(new Map<string, string>());
  // 監視コールバックから最新の内容を参照するための値。依存に含めると
  // 打鍵のたびに IPC リスナーを張り直すことになるため ref で持つ。
  const activeNoteContentRef = useRef('');

  /** エディタ内容を state と ref の両方へ反映する（監視コールバックは ref を見る）。 */
  const setActiveContent = useCallback((next: string) => {
    activeNoteContentRef.current = next;
    setActiveNoteContent(next);
  }, []);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [themeId, setThemeId] = useState<string>(getOsThemeId());
  const [osThemeId, setOsThemeId] = useState<OsThemeId>(getOsThemeId());

  useEffect(() => {
    const unsub = observeOsTheme(setOsThemeId);
    return unsub;
  }, []);

  /** ユーザーが明示的に選択していない（デフォルトテーマの）ときはOSの外観モードに従う。 */
  const effectiveThemeId = useMemo(
    () => resolveEffectiveThemeId(themeId, osThemeId),
    [themeId, osThemeId],
  );
  const [fontSettings, setFontSettings] = useState<FontSettings>(
    DEFAULT_FONT_SETTINGS,
  );
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [livePreview, setLivePreview] = useState(false);
  const [vimMode, setVimMode] = useState(false);
  const [locale, setLocale] = useState<Locale>('en');
  const [graphSettings, setGraphSettings] = useState<GraphSettings>(
    DEFAULT_GRAPH_SETTINGS,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [tagFilterMode, setTagFilterMode] = useState<TagFilterMode>('any');
  const [tagSortMode, setTagSortMode] = useState<TagSortMode>('manual');
  const [tagFilteredNotes, setTagFilteredNotes] = useState<NoteMeta[]>([]);
  const [noteTags, setNoteTags] = useState<Tag[]>([]);
  // await 中にノートやタグが切り替わっても、呼び出し時点の ID と最新値を
  // 照合できるように最新値を ref でも保持する。
  const activeNoteIdRef = useRef(activeNoteId);
  const noteTagsRef = useRef(noteTags);
  const selectedTagIdsRef = useRef(selectedTagIds);
  const tagFilterModeRef = useRef(tagFilterMode);
  useEffect(() => {
    activeNoteIdRef.current = activeNoteId;
  }, [activeNoteId]);
  useEffect(() => {
    noteTagsRef.current = noteTags;
  }, [noteTags]);
  useEffect(() => {
    selectedTagIdsRef.current = selectedTagIds;
  }, [selectedTagIds]);
  useEffect(() => {
    tagFilterModeRef.current = tagFilterMode;
  }, [tagFilterMode]);
  const [trashedNotes, setTrashedNotes] = useState<TrashedNote[]>([]);
  const [vaultPath, setVaultPath] = useState<string | null>(null);
  const [vaultReady, setVaultReady] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  /** 初回ロード値の反映が終わるまで persist effect を止める。 */
  const persistEnabledRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  // タグフィルタの取得順が入れ替わっても古い結果を捨てるためのリクエスト番号
  const tagFilterRequestRef = useRef(0);
  // 他ウィンドウ（設定ウィンドウ等）から settings:changed で適用した直後の
  // エコーバック（同一内容の再 push）を抑止するフラグ
  const syncedSettingsRef = useRef(false);
  const [keymapOverrides, setKeymapOverrides] = useState<
    Record<string, string>
  >({});
  const [saveRequest, setSaveRequest] = useState(0);
  const [titleFocusRequest, setTitleFocusRequest] = useState(0);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const actionStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const graphRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  // テンプレートセレクター状態
  const [isTemplateSelectorOpen, setIsTemplateSelectorOpen] = useState(false);
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [templateFocusRequest, setTemplateFocusRequest] = useState(0);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const { t } = useMemo(
    () => createTranslator(locale, getDictionary(locale)),
    [locale],
  );

  const flashStatus = useCallback((message: string) => {
    setActionStatus(message);
    if (actionStatusTimerRef.current)
      clearTimeout(actionStatusTimerRef.current);
    actionStatusTimerRef.current = setTimeout(
      () => setActionStatus(null),
      5000,
    );
  }, []);

  const effectiveKeymap = useMemo(
    () => resolveKeymap(keymapOverrides),
    [keymapOverrides],
  );

  const handleSidebarWidthChange = useCallback((width: number) => {
    setSidebarWidth(clampSidebarWidth(width));
  }, []);

  const handleSidebarWidthReset = useCallback(() => {
    setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
  }, []);

  const [activeNote, setActiveNote] = useState<Note | null>(null);

  const selectedNote: NoteMeta | null = activeNote
    ? {
        id: activeNote.id,
        title: activeNote.title,
        folderId: activeNote.folderId,
        updatedAt: activeNote.updatedAt,
      }
    : null;

  const dailyNotes = useMemo(() => collectDailyNotes(tree), [tree]);

  const isTagFiltering = selectedTagIds.length > 0;
  /**
   * Sidebar list for the tag view. When a note search is active it is
   * intersected by id, so tag filtering and full-text search work together.
   */
  const tagViewNotes = useMemo<TagViewNote[]>(() => {
    if (!isTagFiltering) return [];
    if (searchQuery.trim() === '') return tagFilteredNotes;
    return intersectTagNotes(tagFilteredNotes, searchResults);
  }, [isTagFiltering, searchQuery, searchResults, tagFilteredNotes]);

  const refreshTree = useCallback(async () => {
    const next = await window.api.getTree();
    setTree(next);
  }, []);

  /** タグ一覧を取り直す。戻り値を呼び出し側（選択の整合性チェックなど）も使う。 */
  const refreshTags = useCallback(async () => {
    const next = await window.api.listTags();
    setTags(next);
    return next;
  }, []);

  /** Git status とコミットログを取り直す。失敗しても前のスナップショットを保持する。 */
  const refreshGit = useCallback(async () => {
    if (!gitEnabledRef.current) return;
    try {
      const [status, log] = await Promise.all([
        window.api.gitStatus(),
        window.api.gitLog(),
      ]);
      setGitStatusList(status);
      setGitLogList(log);
    } catch {
      console.error('failed to refresh git status');
    }
  }, []);

  const handleGitCommit = useCallback(async () => {
    if (!gitCommitMessage.trim()) return;
    setIsGitCommitting(true);
    try {
      const result = await window.api.gitCommit(gitCommitMessage);
      if (result.committed) {
        setGitCommitMessage('');
        flashStatus('Committed');
      } else {
        flashStatus('Nothing to commit');
      }
      await refreshGit();
    } catch {
      flashStatus('Failed to commit');
    } finally {
      setIsGitCommitting(false);
    }
  }, [gitCommitMessage, refreshGit, flashStatus]);

  const handleGitStage = useCallback(
    async (path: string) => {
      try {
        await window.api.gitStage(path);
        await refreshGit();
      } catch {
        flashStatus('Failed to stage file');
      }
    },
    [refreshGit, flashStatus],
  );

  const handleGitUnstage = useCallback(
    async (path: string) => {
      try {
        await window.api.gitUnstage(path);
        await refreshGit();
      } catch {
        flashStatus('Failed to unstage file');
      }
    },
    [refreshGit, flashStatus],
  );

  const handleGitDiscard = useCallback(
    async (path: string) => {
      if (!window.confirm(t('git.discardConfirm'))) return;
      try {
        await window.api.gitDiscard(path);
        await refreshGit();
        setGitSelectedFile(null);
      } catch {
        flashStatus('Failed to discard file changes');
      }
    },
    [refreshGit, flashStatus, t],
  );

  const handleGitSelectFile = useCallback(
    async (path: string | null) => {
      setGitSelectedFile(path);
      setGitDiff(null);
      if (!path) return;
      try {
        const status = gitStatusListRef.current.find((s) => s.path === path);
        // Staged files show the diff against the index; everything else shows
        // the working-tree diff.
        const diff = await window.api.gitDiff(path, status?.staged ?? false);
        setGitDiff(diff);
      } catch {
        setGitDiff('');
        flashStatus('Failed to load diff');
      }
    },
    [flashStatus],
  );

  /** ゴミ箱一覧を取り直す。 */
  const refreshTrashedNotes = useCallback(async () => {
    setTrashedNotes(await window.api.listTrashedNotes());
  }, []);

  const refreshNoteTags = useCallback(async (noteId: string | null) => {
    if (!noteId) {
      noteTagsRef.current = [];
      setNoteTags([]);
      return;
    }
    try {
      const next = await window.api.getNoteTags(noteId);
      if (activeNoteIdRef.current !== noteId) return;
      noteTagsRef.current = next;
      setNoteTags(next);
    } catch {
      if (activeNoteIdRef.current !== noteId) return;
      noteTagsRef.current = [];
      setNoteTags([]);
    }
  }, []);

  /** 選択中タグでノートを絞る（mode = any: OR / all: AND）。 */
  const refreshTagFilteredNotes = useCallback(
    async (tagIds: string[], mode: TagFilterMode) => {
      const requestId = ++tagFilterRequestRef.current;
      if (tagIds.length === 0) {
        setTagFilteredNotes([]);
        return;
      }
      try {
        const next = await window.api.listNotesByTag(tagIds, mode);
        if (requestId !== tagFilterRequestRef.current) return;
        setTagFilteredNotes(next);
      } catch {
        if (requestId !== tagFilterRequestRef.current) return;
        setTagFilteredNotes([]);
      }
    },
    [],
  );

  /** グラフデータを取り直す。失敗時は直前のスナップショットを保持する。 */
  const refreshGraph = useCallback(async () => {
    try {
      setGraphData(await window.api.getGraph());
    } catch (error) {
      // keep the previous snapshot on failure
      console.error('failed to refresh graph data', error);
    }
  }, []);

  /** グラフ表示中のノート保存後にデバウンスしてグラフを取り直す。 */
  const scheduleGraphRefresh = useCallback(() => {
    if (mainView !== 'graph') return;
    if (graphRefreshTimerRef.current)
      clearTimeout(graphRefreshTimerRef.current);
    graphRefreshTimerRef.current = setTimeout(() => {
      graphRefreshTimerRef.current = null;
      void refreshGraph();
    }, 400);
  }, [mainView, refreshGraph]);

  const bootstrap = useCallback(async () => {
    const loaded = await window.api.readSettings();
    const vault = await window.api.getVault();
    setVaultPath(vault.path);
    setGitEnabled(!!vault.gitEnabled);
    setVaultReady(true);
    hydrateDisabledPlugins(loaded.disabledPlugins);
    configurePluginPersistence((ids) => {
      void window.api.updateSettings({ disabledPlugins: ids });
    });
    const themeValid =
      isBuiltinTheme(loaded.themeId) || isPluginEnabled(loaded.themeId);
    setThemeId(themeValid ? loaded.themeId : getOsThemeId());
    setFontSettings(loaded.fontSettings);
    setKeymapOverrides(loaded.keymap ?? {});
    setLocale(loaded.locale);
    setTransparentBackground(loaded.appearance.transparentBackground);
    setLivePreview(loaded.editor.livePreview);
    setVimMode(loaded.editor.vimMode);
    // 保存済みの値と既定値が同じときは参照を保って不要な再保存を避ける
    setGraphSettings((current) =>
      current.linkDistance === loaded.graph.linkDistance &&
      current.gravity === loaded.graph.gravity
        ? current
        : loaded.graph,
    );
    // ロード値の反映と同時に「読み込み完了」を立てる。persist effect はこの
    // コミットではまだ無効で、直後に走る有効化 effect から書き込みを許可する。
    setSettingsLoaded(true);
    await refreshTree();
    // タグ取得が失敗しても例外を投げない（投げると下の catch がツリーを消してしまう）
    await refreshTags().catch(() => {
      // no-op; the tags tab simply stays empty
    });
    await refreshTrashedNotes().catch(() => {
      // no-op; the trash tab simply stays empty
    });
  }, [refreshTree, refreshTags, refreshTrashedNotes]);

  /** vault フォルダを選択する。選択後はツリー/タグ/ゴミ箱を取り直す。 */
  const handleChooseVault = useCallback(async () => {
    const res = await window.api.chooseVault();
    if (!res) return;
    setVaultPath(res.path);
    setGitEnabled(!!res.gitEnabled);
    await refreshTree();
    await refreshTags().catch(() => {});
    await refreshTrashedNotes().catch(() => {});
  }, [refreshTree, refreshTags, refreshTrashedNotes]);

  const handleCheckForUpdates = useCallback(async () => {
    try {
      const status = await window.api.checkForUpdates();
      setUpdateStatus(status);
      if (status.state === 'available') {
        flashStatus(
          t('app.update.available', { version: String(status.version ?? '') }),
        );
      } else if (status.state === 'error') {
        flashStatus(
          t('app.update.checkError', { error: String(status.error ?? '') }),
        );
      }
    } catch {
      // エラーは checkForUpdates / onUpdateStatus 側でハンドル済み
    }
  }, [flashStatus, t]);

  const handleInstallUpdate = useCallback(async () => {
    try {
      const result = await window.api.installUpdate();
      if (!result.ok) {
        flashStatus(result.error ?? 'Failed to install update');
      }
    } catch {
      flashStatus('Failed to install update');
    }
  }, [flashStatus]);

  useEffect(() => {
    let cancelled = false;
    void bootstrap()
      .then(() => {
        // no-op; bootstrap keeps its own error handling
      })
      .catch(() => {
        if (!cancelled) setTree([]);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrap]);

  // 他ウィンドウ（設定ウィンドウ等）からの設定変更を即座にメイン画面へ反映する。
  useEffect(() => {
    const unsub = window.api.onSettingsChanged?.((next: unknown) => {
      const settings = next as AppSettings | null;
      if (!settings) return;
      // ウォッチャーからの settings:set 再送信を抑止する。
      syncedSettingsRef.current = true;
      setThemeId(settings.themeId);
      setFontSettings(settings.fontSettings);
      setTransparentBackground(settings.appearance.transparentBackground);
      setLivePreview(settings.editor.livePreview);
      setVimMode(settings.editor.vimMode);
      setKeymapOverrides(settings.keymap ?? {});
      setLocale(settings.locale);
      setGraphSettings((current) =>
        current.linkDistance === settings.graph.linkDistance &&
        current.gravity === settings.graph.gravity
          ? current
          : settings.graph,
      );
      if (settings.vault.path !== null) {
        setVaultPath(settings.vault.path);
      }
      // ウォッチャーを再開する。
      setTimeout(() => {
        syncedSettingsRef.current = false;
      }, 0);
    });
    return () => unsub?.();
  }, []);

  // アップデート状態をリアルタイムで反映する。
  useEffect(() => {
    const off = window.api.onUpdateStatus((status) => {
      setUpdateStatus(status);
    });
    return () => off();
  }, []);

  const openNote = useCallback(
    async (noteId: string) => {
      const note = await window.api.readNote(noteId);
      if (!note) return;
      activeNoteIdRef.current = note.id;
      setActiveNoteId(note.id);
      savedContentsRef.current.set(note.id, note.content);
      setActiveContent(note.content);
      setActiveNote(note);
    },
    [setActiveContent],
  );

  const handleSelectNote = useCallback(
    (item: TreeItem) => {
      if (item.type === 'note') {
        void openNote(item.id);
      }
    },
    [openNote],
  );

  const handleOpenNoteFromGraph = useCallback(
    (id: string) => {
      setMainView('note');
      void openNote(id);
    },
    [openNote],
  );

  const handleContentChange = useCallback(
    (content: string) => {
      setActiveContent(content);
    },
    [setActiveContent],
  );

  const handleSaveNote = useCallback(
    async (noteId: string, content: string) => {
      await window.api.saveNote(noteId, content);
      savedContentsRef.current.set(noteId, content);
      scheduleGraphRefresh();
    },
    [scheduleGraphRefresh],
  );

  /** テンプレート一覧を読み込む（組込みテンプレート + ユーザーテンプレート）。 */
  const loadTemplates = useCallback(async () => {
    try {
      const userTemplates = await window.api.listTemplates();
      const builtin = getBuiltinTemplates(locale).map((t) => ({
        name: t.name,
        filename: t.filename,
        content: t.content,
      }));
      // 組込みテンプレートを先頭に、重複するファイル名はユーザーテンプレートを優先
      const builtinFilenames = new Set(builtin.map((t) => t.filename));
      const filteredUser = userTemplates.filter(
        (t) => !builtinFilenames.has(t.filename),
      );
      setTemplates([...builtin, ...filteredUser]);
    } catch {
      setTemplates(
        getBuiltinTemplates(locale).map((t) => ({
          name: t.name,
          filename: t.filename,
          content: t.content,
        })),
      );
    }
  }, [locale]);

  const handleCreateNote = useCallback(async () => {
    await loadTemplates();
    setTemplateFocusRequest((n) => n + 1);
    setIsTemplateSelectorOpen(true);
  }, [loadTemplates]);

  const handleCreateFolder = useCallback(async () => {
    await window.api.createFolder({});
    await refreshTree();
  }, [refreshTree]);

  const expandDaily = useCallback((nextTree: TreeItem[]) => {
    const dailyId = findDailyFolderId(nextTree);
    if (dailyId) {
      setExpandedFolders((prev) => new Set([...prev, dailyId]));
    }
  }, []);

  const handleCreateDailyNote = useCallback(async () => {
    const { note } = await window.api.getOrCreateDailyNote();
    const next = await window.api.getTree();
    setTree(next);
    expandDaily(next);
    scheduleGraphRefresh();
    await openNote(note.id);
  }, [openNote, expandDaily, scheduleGraphRefresh]);

  const handleCalendarSelectNote = useCallback(
    async (noteId: string) => {
      await openNote(noteId);
      setSidebarTab('file');
    },
    [openNote],
  );

  const handleCalendarCreateDailyNote = useCallback(
    async (dateStr: string) => {
      const { note } = await window.api.getOrCreateDailyNote(dateStr);
      const next = await window.api.getTree();
      setTree(next);
      expandDaily(next);
      await openNote(note.id);
      setSidebarTab('file');
    },
    [openNote, expandDaily],
  );

  /** テンプレート選択時の処理。 */
  const handleTemplateSelect = useCallback(
    async (template: TemplateMeta | null) => {
      setIsTemplateSelectorOpen(false);
      if (!template) return;

      // タイトルが空の場合は {{title}} を空文字に置換
      const content = template.content.replace(/\{\{title\}\}/g, '');

      const note = await window.api.createNote({ content });
      await refreshTree();
      scheduleGraphRefresh();
      await openNote(note.id);
      // タイトル入力欄にフォーカス
      setTitleFocusRequest((n) => n + 1);
    },
    [refreshTree, openNote, scheduleGraphRefresh],
  );

  const handleDeleteNode = useCallback(
    async (node: TreeItem) => {
      if (node.type === 'folder') {
        const deletedNoteIds = await window.api.deleteFolder(node.id);
        const deleted = new Set(deletedNoteIds);
        if (activeNoteId && deleted.has(activeNoteId)) {
          savedContentsRef.current.delete(activeNoteId);
          activeNoteIdRef.current = null;
          setActiveNoteId(null);
          setActiveContent('');
          setActiveNote(null);
        }
      } else {
        await window.api.deleteNote(node.id);
        if (activeNoteId === node.id) {
          savedContentsRef.current.delete(node.id);
          activeNoteIdRef.current = null;
          setActiveNoteId(null);
          setActiveContent('');
          setActiveNote(null);
        }
      }
      await refreshTree();
      await refreshTrashedNotes().catch(() => {
        // no-op; the trash tab simply stays empty
      });
      scheduleGraphRefresh();
    },
    [
      activeNoteId,
      refreshTree,
      refreshTrashedNotes,
      setActiveContent,
      scheduleGraphRefresh,
    ],
  );

  const handleRenameNode = useCallback(
    async (node: TreeItem, newName: string) => {
      if (node.type === 'folder') {
        await window.api.renameFolder(node.id, newName);
      } else {
        if (newName === node.title) return;
        await window.api.renameNote(node.id, newName);
        if (activeNoteId === node.id) {
          const note = await window.api.readNote(node.id);
          if (note) {
            savedContentsRef.current.set(note.id, note.content);
            setActiveContent(note.content);
          }
        }
      }
      await refreshTree();
      scheduleGraphRefresh();
    },
    [activeNoteId, refreshTree, setActiveContent, scheduleGraphRefresh],
  );

  const handleMoveNote = useCallback(
    async (noteId: string, folderId: string | null) => {
      const moved = await window.api.moveNote(noteId, folderId);
      if (!moved) return;
      await refreshTree();
      if (activeNoteId === noteId) {
        setActiveNote((current) =>
          current && current.id === noteId
            ? {
                ...current,
                folderId: moved.folderId,
                updatedAt: moved.updatedAt,
              }
            : current,
        );
      }
      scheduleGraphRefresh();
    },
    [activeNoteId, refreshTree, scheduleGraphRefresh],
  );

  const handleToggleFolder = useCallback((id: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleImportMarkdown = useCallback(async () => {
    const result = await window.api.importMarkdown();
    if (!result) return;
    await refreshTree();
    scheduleGraphRefresh();
    const message = result.failed
      ? `Imported ${result.imported}, skipped ${result.skipped} (${result.failed} failed)`
      : `Imported ${result.imported}, skipped ${result.skipped}`;
    flashStatus(message);
  }, [refreshTree, flashStatus, scheduleGraphRefresh]);

  const handleExportMarkdown = useCallback(async () => {
    const result = await window.api.exportMarkdown();
    if (!result) return;
    flashStatus(`Exported ${result.exported}, skipped ${result.skipped}`);
  }, [flashStatus]);

  /** ファイル選択で画像を挿入する（ツールバー / `editor.insert-image`）。 */
  const handlePickImages = useCallback(async () => {
    const view = editorViewRef.current;
    if (!view || !view.dom.isConnected) return;

    try {
      const result = await window.api.pickImages();
      if (!result) return;
      for (const message of result.errors) flashStatus(message);
      if (result.relPaths.length > 0) insertImages(view, result.relPaths);
    } catch {
      flashStatus('Failed to insert image');
    }
  }, [flashStatus]);

  /**
   * vault で外部変更（ウォッチ）が起きたときの再読込。
   * ツリー / タグ / ゴミ箱 / 検索対象を取り直し、アクティブノートの内容も更新する。
   */
  const handleVaultChanged = useCallback(
    async (_relPaths: string[]) => {
      await refreshTree();
      await refreshTrashedNotes().catch(() => {});
      if (mainView === 'graph') {
        await refreshGraph();
      }
      const nextTags = await refreshTags().catch(() => tags);
      setSelectedTagIds((prev) =>
        prev.filter((id) => nextTags.some((t) => t.id === id)),
      );
      await refreshTagFilteredNotes(selectedTagIds, tagFilterMode);
      await refreshNoteTags(activeNoteId);
      // 開いているノートは、未保存の編集がないときだけディスク内容を反映する。
      // アプリ自身の保存も監視イベントとして返ってくるため、保存エコーは
      // 無視し、編集中の内容を古いディスク内容で巻き戻さないようにする。
      if (activeNoteId) {
        const note = await window.api.readNote(activeNoteId);
        if (!note) return;
        const action = externalContentAction({
          current: activeNoteContentRef.current,
          lastSaved: savedContentsRef.current.get(activeNoteId) ?? '',
          disk: note.content,
        });
        if (action === 'apply') {
          savedContentsRef.current.set(activeNoteId, note.content);
          setActiveContent(note.content);
        } else if (action === 'sync-baseline') {
          savedContentsRef.current.set(activeNoteId, note.content);
        }
      }
    },
    [
      activeNoteId,
      mainView,
      refreshGraph,
      refreshNoteTags,
      refreshTagFilteredNotes,
      refreshTags,
      refreshTrashedNotes,
      refreshTree,
      selectedTagIds,
      setActiveContent,
      tagFilterMode,
      tags,
    ],
  );

  useEffect(() => {
    const off = window.api.onVaultChanged((relPaths) => {
      void handleVaultChanged(relPaths);
    });
    return () => off();
  }, [handleVaultChanged]);

  // グラフビューを開いたときにデータを取り直す。
  useEffect(() => {
    if (mainView === 'graph') void refreshGraph();
  }, [mainView, refreshGraph]);

  const handleToggleTag = useCallback((id: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const handleClearTagSelection = useCallback(() => {
    setSelectedTagIds([]);
  }, []);

  const handleSortModeChange = useCallback((mode: TagSortMode) => {
    setTagSortMode(mode);
  }, []);

  const handleFilterModeChange = useCallback((mode: TagFilterMode) => {
    setTagFilterMode(mode);
  }, []);

  const handleRenameTag = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      let renamed: Tag | null = null;
      try {
        renamed = await window.api.renameTag(id, trimmed);
      } catch {
        flashStatus('Failed to rename tag');
        return;
      }
      await refreshTags();
      let nextSelected = selectedTagIds;
      if (renamed !== null && renamed.id !== id) {
        // A rename to an existing name merges into the target tag; keep the
        // selection pointing at the survivor without duplicating it.
        nextSelected = [
          ...new Set(
            selectedTagIds.map((selected) =>
              selected === id ? renamed.id : selected,
            ),
          ),
        ];
        setSelectedTagIds(nextSelected);
      }
      await refreshTagFilteredNotes(nextSelected, tagFilterMode);
      // 開いているノートのチップにも新しい名前を出す
      await refreshNoteTags(selectedNote?.id ?? null);
    },
    [
      flashStatus,
      refreshNoteTags,
      refreshTagFilteredNotes,
      refreshTags,
      selectedNote?.id,
      selectedTagIds,
      tagFilterMode,
    ],
  );

  const handleDeleteTag = useCallback(
    async (id: string) => {
      try {
        await window.api.deleteTag(id);
      } catch {
        flashStatus('Failed to delete tag');
        return;
      }
      setSelectedTagIds((prev) => prev.filter((x) => x !== id));
      await refreshTags();
      await refreshTagFilteredNotes(
        selectedTagIds.filter((tagId) => tagId !== id),
        tagFilterMode,
      );
      await refreshNoteTags(selectedNote?.id ?? null);
    },
    [
      flashStatus,
      refreshNoteTags,
      refreshTagFilteredNotes,
      refreshTags,
      selectedNote?.id,
      selectedTagIds,
      tagFilterMode,
    ],
  );

  const handleSetTagColor = useCallback(
    async (id: string, name: string, color: TagColor | null) => {
      try {
        setTags(await window.api.setTagColor(id, name, color));
      } catch {
        flashStatus('Failed to update tag color');
      }
    },
    [flashStatus],
  );

  const handleReorderTags = useCallback(
    async (ordered: { id: string; name: string }[]) => {
      try {
        setTags(await window.api.reorderTags(ordered));
        setTagSortMode('manual');
      } catch {
        flashStatus('Failed to reorder tags');
      }
    },
    [flashStatus],
  );

  const refreshAfterTrashChange = useCallback(async () => {
    await refreshTrashedNotes();
    await refreshTree();
  }, [refreshTrashedNotes, refreshTree]);

  const handleRestoreTrash = useCallback(
    async (id: string) => {
      try {
        await window.api.restoreTrashedNote(id);
        flashStatus('Note restored');
      } catch {
        flashStatus('Failed to restore note');
        return;
      }
      await refreshAfterTrashChange();
      scheduleGraphRefresh();
    },
    [flashStatus, refreshAfterTrashChange, scheduleGraphRefresh],
  );

  const handlePurgeTrash = useCallback(
    async (id: string) => {
      if (!window.confirm('Delete this note permanently?')) return;
      try {
        await window.api.purgeTrashedNote(id);
        flashStatus('Note permanently deleted');
      } catch {
        flashStatus('Failed to delete note');
        return;
      }
      await refreshAfterTrashChange();
      scheduleGraphRefresh();
    },
    [flashStatus, refreshAfterTrashChange, scheduleGraphRefresh],
  );

  const handlePurgeAllTrash = useCallback(async () => {
    if (!window.confirm('Permanently delete all trashed notes?')) return;
    try {
      const purged = await window.api.purgeAllTrashed();
      flashStatus(
        purged === 0
          ? 'Trash is empty'
          : `${purged} note(s) permanently deleted`,
      );
    } catch {
      flashStatus('Failed to empty trash');
      return;
    }
    await refreshAfterTrashChange();
    scheduleGraphRefresh();
  }, [flashStatus, refreshAfterTrashChange, scheduleGraphRefresh]);

  /**
   * タグ追加/削除後に表示中のチップと、件数・タグフィルタを最新化する。
   * await 中に別ノートへ切り替わっていたら表示は上書きしない。
   */
  const applyNoteTagsResult = useCallback(
    async (noteId: string, nextTags: Tag[]) => {
      if (activeNoteIdRef.current !== noteId) return;
      noteTagsRef.current = nextTags;
      setNoteTags(nextTags);
      // 関連付けが変わると件数・タグフィルタの結果が変わる
      await refreshTags();
      if (activeNoteIdRef.current !== noteId) return;
      await refreshTagFilteredNotes(
        selectedTagIdsRef.current,
        tagFilterModeRef.current,
      );
    },
    [refreshTagFilteredNotes, refreshTags],
  );

  const handleAddNoteTag = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      const noteId = activeNoteIdRef.current;
      if (trimmed === '' || noteId === null) return;
      let result: AddTagToNoteResult;
      try {
        // main 側で既存タグの再利用 / 新規作成と付与を 1 操作で行う
        result = await window.api.addNoteTag(noteId, trimmed);
      } catch {
        if (activeNoteIdRef.current === noteId) {
          flashStatus('Failed to add tag');
        }
        return;
      }
      // await 中に別ノートへ切り替わったら中断する（別ノートへ書き込まない）
      if (activeNoteIdRef.current !== noteId) return;
      if (result.tags.length === 0) {
        flashStatus('Failed to add tag');
        return;
      }
      if (!result.added) {
        flashStatus(t('app.status.tagAlreadyAdded'));
        return;
      }
      await applyNoteTagsResult(noteId, result.tags);
    },
    [applyNoteTagsResult, flashStatus, t],
  );

  const handleRemoveNoteTag = useCallback(
    async (tagId: string) => {
      // 削除は差分の tagId だけを main に渡す。追加と連続しても main 側の
      // キューが最新ファイルを読んで該当タグだけを外すため、追加分を消さない。
      const noteId = activeNoteIdRef.current;
      if (noteId === null) return;
      let nextTags: Tag[];
      try {
        nextTags = await window.api.removeNoteTag(noteId, tagId);
      } catch {
        if (activeNoteIdRef.current === noteId) {
          flashStatus('Failed to update tags');
        }
        return;
      }
      await applyNoteTagsResult(noteId, nextTags);
    },
    [applyNoteTagsResult, flashStatus],
  );

  useEffect(() => {
    void refreshNoteTags(activeNoteId);
  }, [refreshNoteTags, activeNoteId]);

  useEffect(() => {
    void refreshTagFilteredNotes(selectedTagIds, tagFilterMode);
  }, [refreshTagFilteredNotes, selectedTagIds, tags, tagFilterMode]);

  useEffect(() => {
    applyTheme(effectiveThemeId);
  }, [effectiveThemeId]);

  useEffect(() => {
    if (persistEnabledRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ themeId });
    }
  }, [themeId]);

  useEffect(() => {
    applyFontSettings(fontSettings);
    if (persistEnabledRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ fontSettings });
    }
  }, [fontSettings]);

  useEffect(() => {
    if (persistEnabledRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ keymap: keymapOverrides });
    }
  }, [keymapOverrides]);

  useEffect(() => {
    applyTransparentBackground(transparentBackground);
    if (persistEnabledRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({
        appearance: { transparentBackground },
      });
    }
  }, [transparentBackground]);

  useEffect(() => {
    if (persistEnabledRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ editor: { livePreview } });
    }
  }, [livePreview]);

  useEffect(() => {
    if (persistEnabledRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ editor: { vimMode } });
    }
  }, [vimMode]);

  useEffect(() => {
    // スライダーの連続操作で DB へ毎回書き込まないようデバウンスする
    if (!persistEnabledRef.current) return;
    const timer = setTimeout(() => {
      void window.api.updateSettings({ graph: graphSettings });
    }, 300);
    return () => clearTimeout(timer);
  }, [graphSettings]);

  // bootstrap で読み込んだ値を反映し終えたコミットの後に永続化を許可する。
  // 永続化 effect より後に置くことで、同じコミット内の書き戻しを確実に防ぐ。
  useEffect(() => {
    if (settingsLoaded) persistEnabledRef.current = true;
  }, [settingsLoaded]);

  useEffect(() => {
    if (!syncedSettingsRef.current) return;
    // 上の永続化 effect が今回のコミットで走った後にフラグを解除する
    const timer = setTimeout(() => {
      syncedSettingsRef.current = false;
    }, 0);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    return () => {
      if (actionStatusTimerRef.current)
        clearTimeout(actionStatusTimerRef.current);
      if (graphRefreshTimerRef.current)
        clearTimeout(graphRefreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const query = searchQuery.trim();
    if (!query) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void window.api
        .searchNotes(query)
        .then((results) => {
          if (!cancelled) setSearchResults(results);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const keymapActions: Record<string, () => void> = {
    'app.search-notes': () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    },
    'app.command-palette': () => setIsCommandPaletteOpen((v) => !v),
    'app.new-note': () => void handleCreateNote(),
    'app.new-note-from-template': () => void handleCreateNote(),
    'app.save-note': () => setSaveRequest((c) => c + 1),
    'app.toggle-sidebar': () => setIsSidebarOpen((v) => !v),
    'app.open-settings': () => void window.api.openSettingsWindow(),
    'app.view-editor': () => setViewMode('editor'),
    'app.view-split': () => setViewMode('split'),
    'app.view-preview': () => setViewMode('preview'),
    'editor.bold': () => {
      if (editorViewRef.current) bold(editorViewRef.current);
    },
    'editor.italic': () => {
      if (editorViewRef.current) italic(editorViewRef.current);
    },
    'editor.strikethrough': () => {
      if (editorViewRef.current) strikethrough(editorViewRef.current);
    },
    'editor.bullet-list': () => {
      if (editorViewRef.current) bulletList(editorViewRef.current);
    },
    'editor.ordered-list': () => {
      if (editorViewRef.current) orderedList(editorViewRef.current);
    },
    'editor.code-block': () => {
      if (editorViewRef.current) codeBlock(editorViewRef.current);
    },
    'editor.blockquote': () => {
      if (editorViewRef.current) blockquote(editorViewRef.current);
    },
    'editor.insert-link': () => {
      if (editorViewRef.current) insertLink(editorViewRef.current);
    },
    'editor.insert-image': () => {
      void handlePickImages();
    },
  };

  /** Commands displayed in the command palette. Builds the registry from the
   *  keymap catalog and effective shortcuts, with a fixed display order. */
  const commands = useMemo(
    () => buildCommandRegistry(effectiveKeymap),
    [effectiveKeymap],
  );

  const handleCommandSelect = useCallback(
    async (command: Command | null) => {
      setIsCommandPaletteOpen(false);
      if (!command) return;

      try {
        switch (command.id) {
          case 'app.new-note': {
            // Same behaviour as the keymap action `app.new-note`: open the
            // template selector to create a new note.
            await handleCreateNote();
            break;
          }
          case 'app.new-note-from-template':
            await handleCreateNote();
            break;
          case 'app.save-note': {
            if (activeNoteId) {
              await handleSaveNote(activeNoteId, activeNoteContentRef.current);
            } else {
              flashStatus('No active note to save');
            }
            break;
          }
          case 'app.search-notes':
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
            break;
          case 'app.toggle-sidebar':
            setIsSidebarOpen((v) => !v);
            break;
          case 'app.open-settings':
            void window.api.openSettingsWindow();
            break;
          case 'app.view-editor':
            setViewMode('editor');
            break;
          case 'app.view-split':
            setViewMode('split');
            break;
          case 'app.view-preview':
            setViewMode('preview');
            break;
        }
      } catch {
        flashStatus('Failed to execute command');
      }
    },
    [
      activeNoteId,
      flashStatus,
      handleCreateNote,
      handleSaveNote,
      searchInputRef,
      setIsSidebarOpen,
      setViewMode,
    ],
  );

  useKeymapDispatcher({
    bindings: effectiveKeymap,
    actions: keymapActions,
    disabled: false,
  });

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-app-window text-app-text-primary">
      <NoteSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        width={sidebarWidth}
        onWidthChange={handleSidebarWidthChange}
        onWidthReset={handleSidebarWidthReset}
        sidebarTab={sidebarTab}
        onSidebarTabChange={setSidebarTab}
        tree={tree}
        selectedNote={selectedNote}
        onSelectNote={handleSelectNote}
        onCreateNote={handleCreateNote}
        onCreateFolder={handleCreateFolder}
        onCreateDailyNote={handleCreateDailyNote}
        onDeleteNode={handleDeleteNode}
        onRenameNode={handleRenameNode}
        onMoveNote={handleMoveNote}
        onOpenSettings={() => void window.api.openSettingsWindow()}
        onImportMarkdown={handleImportMarkdown}
        onExportMarkdown={handleExportMarkdown}
        statusMessage={actionStatus}
        gitEnabled={gitEnabled}
        expandedFolders={expandedFolders}
        onToggleFolder={handleToggleFolder}
        dailyNotes={dailyNotes}
        onCalendarSelectNote={handleCalendarSelectNote}
        onCalendarCreateDailyNote={handleCalendarCreateDailyNote}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchResults={searchQuery.trim() ? searchResults : []}
        searchInputRef={searchInputRef}
        tags={tags}
        selectedTagIds={selectedTagIds}
        tagSortMode={tagSortMode}
        onTagSortModeChange={handleSortModeChange}
        tagFilterMode={tagFilterMode}
        onTagFilterModeChange={handleFilterModeChange}
        onToggleTag={handleToggleTag}
        onRenameTag={handleRenameTag}
        onDeleteTag={handleDeleteTag}
        onSetTagColor={handleSetTagColor}
        onReorderTags={handleReorderTags}
        onClearSelection={handleClearTagSelection}
        isTagsCollapsed={isTagsCollapsed}
        onToggleTagsCollapsed={() =>
          setIsTagsCollapsed((collapsed) => !collapsed)
        }
        tagFilteredNotes={tagViewNotes}
        isTagFiltering={isTagFiltering}
        trashedNotes={trashedNotes}
        onRestoreTrash={handleRestoreTrash}
        onPurgeTrash={handlePurgeTrash}
        onPurgeAllTrash={handlePurgeAllTrash}
      />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          isOpen={isSidebarOpen}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
          mainView={mainView}
          onToggleMainView={() =>
            setMainView((v) => (v === 'graph' ? 'note' : 'graph'))
          }
          updateState={updateStatus?.state ?? undefined}
          locale={locale}
          onCheckForUpdates={handleCheckForUpdates}
          onInstallUpdate={handleInstallUpdate}
          platform={window.api.platform}
          isMaximized={isMaximized}
          onMinimize={() => {
            void window.api.windowControls.minimize();
          }}
          onToggleMaximize={() => {
            void window.api.windowControls.toggleMaximize();
          }}
          onClose={() => {
            void window.api.windowControls.close();
          }}
        />
        <div className="min-h-0 flex-1">
          {mainView === 'graph' ? (
            <GraphView
              data={graphData}
              onOpenNote={handleOpenNoteFromGraph}
              settings={graphSettings}
            />
          ) : sidebarTab === 'git' ? (
            <GitView
              isOpen={true}
              gitEnabled={gitEnabled}
              status={gitStatusList}
              log={gitLogList}
              diff={gitDiff}
              selectedFile={gitSelectedFile}
              isCommitting={isGitCommitting}
              commitMessage={gitCommitMessage}
              onRefresh={refreshGit}
              onCommitMessageChange={setGitCommitMessage}
              onCommit={handleGitCommit}
              onStage={handleGitStage}
              onUnstage={handleGitUnstage}
              onDiscard={handleGitDiscard}
              onSelectFile={handleGitSelectFile}
            />
          ) : (
            <MarkdownEditor
              activeNote={activeNote}
              content={activeNoteContent}
              viewMode={viewMode}
              livePreview={livePreview}
              vimMode={vimMode}
              onViewModeChange={setViewMode}
              onContentChange={handleContentChange}
              onSave={handleSaveNote}
              saveRequest={saveRequest}
              titleFocusRequest={titleFocusRequest}
              onEditorViewReady={(view) => {
                editorViewRef.current = view;
              }}
              onRename={(noteId, newTitle) => {
                void handleRenameNode(
                  {
                    id: noteId,
                    title: '',
                    type: 'note',
                    folderId: null,
                    updatedAt: 0,
                  } as TreeItem,
                  newTitle,
                );
              }}
              noteTags={noteTags}
              allTags={tags}
              onAddTag={handleAddNoteTag}
              onRemoveTag={handleRemoveNoteTag}
              onAttachImage={(input) => window.api.attachImage(input)}
              onPickImages={() => void handlePickImages()}
              getPathForFile={(file) => window.api.getPathForFile(file)}
              onImageError={flashStatus}
            />
          )}
        </div>
      </main>
      <TemplateSelector
        isOpen={isTemplateSelectorOpen}
        templates={templates}
        focusRequest={templateFocusRequest}
        locale={locale}
        onClose={() => setIsTemplateSelectorOpen(false)}
        onSelect={handleTemplateSelect}
      />
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={commands}
        onSelect={handleCommandSelect}
      />
      {vaultReady && vaultPath === null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-[min(480px,92vw)] rounded-xl border border-app-border bg-app-window p-6 shadow-[var(--app-shadow-lg)]">
            <h2 className="text-base font-semibold text-app-text-primary">
              {t('app.vaultChoose.title')}
            </h2>
            <p className="mt-2 text-sm text-app-text-secondary">
              {t('app.vaultChoose.description')}
            </p>
            <div className="mt-4 flex justify-end">
              <Button variant="primary" size="lg" onClick={handleChooseVault}>
                {t('app.vaultChoose.button')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
