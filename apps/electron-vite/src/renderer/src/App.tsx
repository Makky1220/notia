import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { Header } from './components/layout/Header';
import { MarkdownEditor } from './components/editor/MarkdownEditor';
import { GraphView } from './components/graph/GraphView';
import { NoteSidebar } from './components/layout/NoteSidebar';
import { SettingsModal } from './components/settings/SettingsModal';
import { Button } from './components/ui/Button';
import { CommandPalette, type Command } from './components/ui/CommandPalette';
import { TemplateSelector } from './components/ui/TemplateSelector';
import {
  applyFontSettings,
  DEFAULT_FONT_SETTINGS,
  type FontSettings,
} from './lib/fonts';
import {
  applyTheme,
  applyTransparentBackground,
  configurePluginPersistence,
  DEFAULT_THEME_ID,
  hydrateDisabledPlugins,
  isPluginEnabled,
} from './plugins';
import {
  type GraphData,
  type Note,
  type NoteMeta,
  type SearchResult,
  type Tag,
  type TemplateMeta,
  type TrashedNote,
  type TreeItem,
} from '#preload/index.d';
import { KEYMAP_ACTIONS, resolveKeymap } from '#shared/keymap';
import {
  DEFAULT_GRAPH_SETTINGS,
  type GraphSettings,
} from '#shared/graph-settings';
import { type EditorView } from '@codemirror/view';

import { useKeymapDispatcher } from './hooks/useKeymapDispatcher';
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
import { BUILTIN_TEMPLATES } from './templates';

type ViewMode = 'editor' | 'split' | 'preview';
type SidebarTab = 'file' | 'calendar' | 'tags' | 'trash';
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
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [mainView, setMainView] = useState<MainView>('note');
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
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontSettings, setFontSettings] = useState<FontSettings>(
    DEFAULT_FONT_SETTINGS,
  );
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [livePreview, setLivePreview] = useState(false);
  const [vimMode, setVimMode] = useState(false);
  const [graphSettings, setGraphSettings] = useState<GraphSettings>(
    DEFAULT_GRAPH_SETTINGS,
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [tagFilteredNotes, setTagFilteredNotes] = useState<NoteMeta[]>([]);
  const [noteTags, setNoteTags] = useState<Tag[]>([]);
  const [trashedNotes, setTrashedNotes] = useState<TrashedNote[]>([]);
  const [vaultPath, setVaultPath] = useState<string | null>(null);
  const [gitEnabled, setGitEnabled] = useState(true);
  const [vaultReady, setVaultReady] = useState(false);
  const settingsReadyRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  // タグフィルタの取得順が入れ替わっても古い結果を捨てるためのリクエスト番号
  const tagFilterRequestRef = useRef(0);
  // pull で適用された設定のエコーバック（同一内容の再 push）を防ぐフラグ
  // （同期レイヤー削除に伴う名残。現在は true にならない）
  const syncedSettingsRef = useRef(false);
  const [keymapOverrides, setKeymapOverrides] = useState<
    Record<string, string>
  >({});
  const [isKeymapCapturing, setIsKeymapCapturing] = useState(false);
  const [saveRequest, setSaveRequest] = useState(0);
  const [titleFocusRequest, setTitleFocusRequest] = useState(0);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const actionStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const graphRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  // Template selector state
  const [isTemplateSelectorOpen, setIsTemplateSelectorOpen] = useState(false);
  const [templates, setTemplates] = useState<TemplateMeta[]>([]);
  const [templateFocusRequest, setTemplateFocusRequest] = useState(0);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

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

  /** ゴミ箱一覧を取り直す。 */
  const refreshTrashedNotes = useCallback(async () => {
    setTrashedNotes(await window.api.listTrashedNotes());
  }, []);

  const refreshNoteTags = useCallback(async (noteId: string | null) => {
    if (!noteId) {
      setNoteTags([]);
      return;
    }
    try {
      setNoteTags(await window.api.getNoteTags(noteId));
    } catch {
      setNoteTags([]);
    }
  }, []);

  /** 選択中タグの OR 結合でノートを絞る。タグ未選択なら空リスト。 */
  const refreshTagFilteredNotes = useCallback(async (tagIds: string[]) => {
    const requestId = ++tagFilterRequestRef.current;
    if (tagIds.length === 0) {
      setTagFilteredNotes([]);
      return;
    }
    try {
      const next = await window.api.listNotesByTag(tagIds);
      if (requestId !== tagFilterRequestRef.current) return;
      setTagFilteredNotes(next);
    } catch {
      if (requestId !== tagFilterRequestRef.current) return;
      setTagFilteredNotes([]);
    }
  }, []);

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
    setGitEnabled(vault.gitEnabled);
    setVaultReady(true);
    hydrateDisabledPlugins(loaded.disabledPlugins);
    configurePluginPersistence((ids) => {
      void window.api.updateSettings({ disabledPlugins: ids });
    });
    const themeValid =
      loaded.themeId === DEFAULT_THEME_ID || isPluginEnabled(loaded.themeId);
    settingsReadyRef.current = true;
    setThemeId(themeValid ? loaded.themeId : DEFAULT_THEME_ID);
    setFontSettings(loaded.fontSettings);
    setKeymapOverrides(loaded.keymap ?? {});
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
    setGitEnabled(res.gitEnabled);
    await refreshTree();
    await refreshTags().catch(() => {});
    await refreshTrashedNotes().catch(() => {});
  }, [refreshTree, refreshTags, refreshTrashedNotes]);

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

  const openNote = useCallback(
    async (noteId: string) => {
      const note = await window.api.readNote(noteId);
      if (!note) return;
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
      const builtin = BUILTIN_TEMPLATES.map((t) => ({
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
        BUILTIN_TEMPLATES.map((t) => ({
          name: t.name,
          filename: t.filename,
          content: t.content,
        })),
      );
    }
  }, []);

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
    await openNote(note.id);
  }, [openNote, expandDaily]);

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
      await openNote(note.id);
      // タイトル入力欄にフォーカス
      setTitleFocusRequest((n) => n + 1);
    },
    [refreshTree, openNote],
  );

  const handleDeleteNode = useCallback(
    async (node: TreeItem) => {
      if (node.type === 'folder') {
        const deletedNoteIds = await window.api.deleteFolder(node.id);
        const deleted = new Set(deletedNoteIds);
        if (activeNoteId && deleted.has(activeNoteId)) {
          savedContentsRef.current.delete(activeNoteId);
          setActiveNoteId(null);
          setActiveContent('');
          setActiveNote(null);
        }
      } else {
        await window.api.deleteNote(node.id);
        if (activeNoteId === node.id) {
          savedContentsRef.current.delete(node.id);
          setActiveNoteId(null);
          setActiveContent('');
          setActiveNote(null);
        }
      }
      await refreshTree();
      await refreshTrashedNotes().catch(() => {
        // no-op; the trash tab simply stays empty
      });
    },
    [activeNoteId, refreshTree, refreshTrashedNotes, setActiveContent],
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
    },
    [activeNoteId, refreshTree, setActiveContent],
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
    const message = result.failed
      ? `Imported ${result.imported}, skipped ${result.skipped} (${result.failed} failed)`
      : `Imported ${result.imported}, skipped ${result.skipped}`;
    flashStatus(message);
  }, [refreshTree, flashStatus]);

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
      await refreshTagFilteredNotes(selectedTagIds);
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

  const handleCreateTag = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      try {
        await window.api.createTag(trimmed);
      } catch {
        flashStatus('Failed to create tag');
        return;
      }
      await refreshTags();
    },
    [flashStatus, refreshTags],
  );

  const handleRenameTag = useCallback(
    async (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      try {
        await window.api.renameTag(id, trimmed);
      } catch {
        flashStatus('Failed to rename tag');
        return;
      }
      await refreshTags();
      // 開いているノートのチップにも新しい名前を出す
      await refreshNoteTags(selectedNote?.id ?? null);
    },
    [flashStatus, refreshNoteTags, refreshTags, selectedNote?.id],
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
      await refreshNoteTags(selectedNote?.id ?? null);
    },
    [flashStatus, refreshNoteTags, refreshTags, selectedNote?.id],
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
    },
    [flashStatus, refreshAfterTrashChange],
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
    },
    [flashStatus, refreshAfterTrashChange],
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
  }, [flashStatus, refreshAfterTrashChange]);

  /** ノートに付与するタグ id 集合を差分計算して反映する。 */
  const applyNoteTagIds = useCallback(
    async (nextIds: string[]) => {
      const noteId = selectedNote?.id;
      if (!noteId) return;
      try {
        setNoteTags(await window.api.setNoteTags(noteId, nextIds));
      } catch {
        flashStatus('Failed to update tags');
        return;
      }
      // 関連付けが変わればタグフィルタの結果も変わる
      await refreshTagFilteredNotes(selectedTagIds);
    },
    [flashStatus, refreshTagFilteredNotes, selectedNote?.id, selectedTagIds],
  );

  const handleAddNoteTag = useCallback(
    (tagId: string) => {
      const current = noteTags.map((t) => t.id);
      if (current.includes(tagId)) return;
      void applyNoteTagIds([...current, tagId]);
    },
    [applyNoteTagIds, noteTags],
  );

  const handleRemoveNoteTag = useCallback(
    (tagId: string) => {
      const next = noteTags.filter((t) => t.id !== tagId).map((t) => t.id);
      if (next.length === noteTags.length) return;
      void applyNoteTagIds(next);
    },
    [applyNoteTagIds, noteTags],
  );

  useEffect(() => {
    void refreshNoteTags(activeNoteId);
  }, [refreshNoteTags, activeNoteId]);

  useEffect(() => {
    void refreshTagFilteredNotes(selectedTagIds);
  }, [refreshTagFilteredNotes, selectedTagIds, tags]);

  const handleSelectTheme = useCallback((id: string) => {
    setThemeId(id);
  }, []);

  useEffect(() => {
    applyTheme(themeId);
    if (settingsReadyRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ themeId });
    }
  }, [themeId]);

  useEffect(() => {
    applyFontSettings(fontSettings);
    if (settingsReadyRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ fontSettings });
    }
  }, [fontSettings]);

  useEffect(() => {
    if (settingsReadyRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ keymap: keymapOverrides });
    }
  }, [keymapOverrides]);

  useEffect(() => {
    applyTransparentBackground(transparentBackground);
    if (settingsReadyRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({
        appearance: { transparentBackground },
      });
    }
  }, [transparentBackground]);

  useEffect(() => {
    if (settingsReadyRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ editor: { livePreview } });
    }
  }, [livePreview]);

  useEffect(() => {
    if (settingsReadyRef.current && !syncedSettingsRef.current) {
      void window.api.updateSettings({ editor: { vimMode } });
    }
  }, [vimMode]);

  useEffect(() => {
    // スライダーの連続操作で DB へ毎回書き込まないようデバウンスする
    if (!settingsReadyRef.current) return;
    const timer = setTimeout(() => {
      void window.api.updateSettings({ graph: graphSettings });
    }, 300);
    return () => clearTimeout(timer);
  }, [graphSettings]);

  useEffect(() => {
    if (!syncedSettingsRef.current) return;
    // 上の永続化 effect が今回のコミットで走った後にフラグを解除する
    const timer = setTimeout(() => {
      syncedSettingsRef.current = false;
    }, 0);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    // Never leave the dispatcher disabled when the settings UI closes.
    if (!isSettingsOpen) setIsKeymapCapturing(false);
  }, [isSettingsOpen]);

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
    if (!query) {
      setSearchResults([]);
      return;
    }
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
    'app.open-settings': () => setIsSettingsOpen(true),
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

  /** Commands displayed in the command palette. Uses keymap catalog labels and
   *  effective shortcuts as-is, avoiding duplicate definitions. */
  const commands = useMemo(() => {
    const byId = new Map(
      KEYMAP_ACTIONS.map((action) => [action.id, action] as const),
    );
    const descriptions: Record<string, string> = {
      'app.new-note': 'Create a new empty note',
      'app.new-note-from-template': 'Create a note from a template',
      'app.save-note': 'Save the currently open note',
      'app.search-notes': 'Search notes in the vault',
      'app.toggle-sidebar': 'Show or hide the sidebar',
      'app.open-settings': 'Open the settings modal',
      'app.view-editor': 'Switch to editor view',
      'app.view-split': 'Switch to split view',
      'app.view-preview': 'Switch to preview view',
    };
    const order = [
      'app.new-note',
      'app.new-note-from-template',
      'app.save-note',
      'app.search-notes',
      'app.toggle-sidebar',
      'app.open-settings',
      'app.view-editor',
      'app.view-split',
      'app.view-preview',
    ] as const;
    return order.map((id) => {
      const action = byId.get(id)!;
      return {
        id: action.id,
        label: action.label,
        description: descriptions[id],
        keybinding: effectiveKeymap[id] || undefined,
      };
    });
  }, [effectiveKeymap]);

  const handleCommandSelect = useCallback(
    async (command: Command | null) => {
      setIsCommandPaletteOpen(false);
      if (!command) return;

      switch (command.id) {
        case 'app.new-note': {
          const note = await window.api.createNote({});
          await refreshTree();
          await openNote(note.id);
          setTitleFocusRequest((n) => n + 1);
          break;
        }
        case 'app.new-note-from-template':
          void handleCreateNote();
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
          setIsSettingsOpen(true);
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
    },
    [
      activeNoteId,
      flashStatus,
      handleCreateNote,
      handleSaveNote,
      openNote,
      refreshTree,
      searchInputRef,
      setIsSidebarOpen,
      setIsSettingsOpen,
      setTitleFocusRequest,
      setViewMode,
    ],
  );

  useKeymapDispatcher({
    bindings: effectiveKeymap,
    actions: keymapActions,
    disabled: isKeymapCapturing,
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
        onOpenSettings={() => setIsSettingsOpen(true)}
        onImportMarkdown={handleImportMarkdown}
        onExportMarkdown={handleExportMarkdown}
        statusMessage={actionStatus}
        expandedFolders={expandedFolders}
        onToggleFolder={handleToggleFolder}
        dailyNotes={dailyNotes}
        onCalendarSelectNote={handleCalendarSelectNote}
        onCalendarCreateDailyNote={handleCalendarCreateDailyNote}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        searchResults={searchResults}
        searchInputRef={searchInputRef}
        tags={tags}
        selectedTagIds={selectedTagIds}
        onToggleTag={handleToggleTag}
        onCreateTag={handleCreateTag}
        onRenameTag={handleRenameTag}
        onDeleteTag={handleDeleteTag}
        onClearSelection={handleClearTagSelection}
        tagFilteredNotes={tagFilteredNotes}
        isTagFiltering={selectedTagIds.length > 0}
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
        />
        <div className="min-h-0 flex-1">
          {mainView === 'graph' ? (
            <GraphView
              data={graphData}
              onOpenNote={handleOpenNoteFromGraph}
              settings={graphSettings}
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
        onClose={() => setIsTemplateSelectorOpen(false)}
        onSelect={handleTemplateSelect}
      />
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={commands}
        onSelect={handleCommandSelect}
      />
      <SettingsModal
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        fontSettings={fontSettings}
        onChangeFontSettings={setFontSettings}
        transparentBackground={transparentBackground}
        onChangeTransparentBackground={setTransparentBackground}
        livePreview={livePreview}
        onChangeLivePreview={setLivePreview}
        vimMode={vimMode}
        onChangeVimMode={setVimMode}
        platform={window.api.platform}
        keymapOverrides={keymapOverrides}
        onChangeKeymap={setKeymapOverrides}
        onKeymapCaptureChange={setIsKeymapCapturing}
        graphSettings={graphSettings}
        onChangeGraphSettings={setGraphSettings}
        vaultPath={vaultPath}
        gitEnabled={gitEnabled}
        onChooseVault={handleChooseVault}
      />
      {vaultReady && vaultPath === null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-[min(480px,92vw)] rounded-xl border border-app-border bg-app-window p-6 shadow-[var(--app-shadow-lg)]">
            <h2 className="text-base font-semibold text-app-text-primary">
              Choose a vault folder
            </h2>
            <p className="mt-2 text-sm text-app-text-secondary">
              Notes are stored as Markdown files in a folder you choose. Select
              a folder to get started — this step is required.
            </p>
            <div className="mt-4 flex justify-end">
              <Button variant="primary" size="lg" onClick={handleChooseVault}>
                Choose folder…
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
