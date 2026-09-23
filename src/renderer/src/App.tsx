import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { Header } from './components/layout/Header';
import { MarkdownEditor } from './components/editor/MarkdownEditor';
import { NoteSidebar } from './components/layout/NoteSidebar';
import { SettingsModal } from './components/settings/SettingsModal';
import {
  applyFontSettings,
  DEFAULT_FONT_SETTINGS,
  type FontSettings,
} from './lib/fonts';
import {
  applyTheme,
  configurePluginPersistence,
  DEFAULT_THEME_ID,
  hydrateDisabledPlugins,
  isPluginEnabled,
} from './plugins';
import {
  type EditorTab,
  type NoteMeta,
  type SearchResult,
  type TreeItem,
} from '#preload/index.d';
import { resolveKeymap } from '#shared/keymap';
import { type EditorView } from '@codemirror/view';

import { useKeymapDispatcher } from './hooks/useKeymapDispatcher';
import {
  blockquote,
  bold,
  bulletList,
  codeBlock,
  insertImage,
  insertLink,
  italic,
  orderedList,
  strikethrough,
} from './lib/markdown-commands';

type ViewMode = 'editor' | 'split' | 'preview';
type SidebarTab = 'file' | 'calendar';
interface DailyNoteEntry {
  date: string;
  noteId: string;
}

const DAILY_TITLE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('file');
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [tree, setTree] = useState<TreeItem[]>([]);
  const [openTabs, setOpenTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontSettings, setFontSettings] = useState<FontSettings>(
    DEFAULT_FONT_SETTINGS,
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const settingsReadyRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
  // pull で適用された設定のエコーバック（同一内容の再 push）を防ぐフラグ
  const syncedSettingsRef = useRef(false);
  const [keymapOverrides, setKeymapOverrides] = useState<
    Record<string, string>
  >({});
  const [isKeymapCapturing, setIsKeymapCapturing] = useState(false);
  const [saveRequest, setSaveRequest] = useState(0);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const actionStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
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

  const activeTab = openTabs.find((t) => t.id === activeTabId) ?? null;
  const selectedNote: NoteMeta | null =
    activeTab?.type === 'note' && activeTab.note ? activeTab.note : null;

  const dailyNotes = useMemo(() => collectDailyNotes(tree), [tree]);

  const refreshTree = useCallback(async () => {
    const next = await window.api.getTree();
    setTree(next);
  }, []);

  const bootstrap = useCallback(async () => {
    const loaded = await window.api.readSettings();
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
    await refreshTree();
  }, [refreshTree]);

  /** pull で他端末が変更した設定を UI に適用する（永続化はしない）。 */
  const applySyncedSettings = useCallback((settings: unknown) => {
    const partial =
      typeof settings === 'object' && settings !== null
        ? (settings as Record<string, unknown>)
        : {};
    syncedSettingsRef.current = true;
    if (Array.isArray(partial.disabledPlugins)) {
      hydrateDisabledPlugins(partial.disabledPlugins as string[]);
    }
    if (typeof partial.themeId === 'string') {
      const nextId = partial.themeId;
      const valid = nextId === DEFAULT_THEME_ID || isPluginEnabled(nextId);
      setThemeId(valid ? nextId : DEFAULT_THEME_ID);
    }
    if (partial.fontSettings && typeof partial.fontSettings === 'object') {
      setFontSettings(partial.fontSettings as FontSettings);
    }
    if (partial.keymap && typeof partial.keymap === 'object') {
      setKeymapOverrides(partial.keymap as Record<string, string>);
    }
  }, []);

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

  const openTabForNote = useCallback(
    async (noteId: string) => {
      const existing = openTabs.find(
        (t) => t.type === 'note' && t.note?.id === noteId,
      );
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const note = await window.api.readNote(noteId);
      if (!note) return;
      const newTab: EditorTab = {
        id: `note-${noteId}`,
        type: 'note',
        note,
        content: note.content,
      };
      setOpenTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
    },
    [openTabs],
  );

  const handleSelectNote = useCallback(
    (item: TreeItem) => {
      if (item.type === 'note') {
        void openTabForNote(item.id);
      }
    },
    [openTabForNote],
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setOpenTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId && next.length > 0) {
          const newIdx = Math.min(idx, next.length - 1);
          setActiveTabId(next[newIdx].id);
        } else if (next.length === 0) {
          setActiveTabId(null);
        }
        return next;
      });
    },
    [activeTabId],
  );

  const handleContentChange = useCallback((tabId: string, content: string) => {
    setOpenTabs((prev) =>
      prev.map((t) => (t.id === tabId ? { ...t, content } : t)),
    );
  }, []);

  const handleSaveNote = useCallback(
    async (tabId: string, content: string) => {
      const tab = openTabs.find((t) => t.id === tabId);
      if (!tab || tab.type !== 'note' || !tab.note) return;
      await window.api.saveNote(tab.note.id, content);
    },
    [openTabs],
  );

  const handleCreateNote = useCallback(async () => {
    const note = await window.api.createNote({});
    await refreshTree();
    await openTabForNote(note.id);
  }, [refreshTree, openTabForNote]);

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
    await openTabForNote(note.id);
  }, [openTabForNote, expandDaily]);

  const handleCalendarSelectNote = useCallback(
    async (noteId: string) => {
      await openTabForNote(noteId);
      setSidebarTab('file');
    },
    [openTabForNote],
  );

  const handleCalendarCreateDailyNote = useCallback(
    async (dateStr: string) => {
      const { note } = await window.api.getOrCreateDailyNote(dateStr);
      const next = await window.api.getTree();
      setTree(next);
      expandDaily(next);
      await openTabForNote(note.id);
      setSidebarTab('file');
    },
    [openTabForNote, expandDaily],
  );

  const handleDeleteNode = useCallback(
    async (node: TreeItem) => {
      if (node.type === 'folder') {
        const deletedNoteIds = await window.api.deleteFolder(node.id);
        const deleted = new Set(deletedNoteIds);
        setOpenTabs((prev) =>
          prev.filter(
            (t) => t.type !== 'note' || !t.note || !deleted.has(t.note.id),
          ),
        );
      } else {
        await window.api.deleteNote(node.id);
        setOpenTabs((prev) =>
          prev.filter((t) => t.type !== 'note' || t.note?.id !== node.id),
        );
      }
      await refreshTree();
    },
    [refreshTree],
  );

  const handleRenameNode = useCallback(
    async (node: TreeItem, newName: string) => {
      if (node.type === 'folder') {
        await window.api.renameFolder(node.id, newName);
      } else {
        if (newName === node.title) return;
        await window.api.renameNote(node.id, newName);
        setOpenTabs((prev) =>
          prev.map((t) =>
            t.type === 'note' && t.note?.id === node.id
              ? { ...t, note: { ...t.note, title: newName } }
              : t,
          ),
        );
      }
      await refreshTree();
    },
    [refreshTree],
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

  /** pull で他端末が変更したノートを開いているタブへ反映する。 */
  const handleSyncNotesChanged = useCallback(
    async (noteIds: unknown) => {
      await refreshTree();
      const ids = new Set((Array.isArray(noteIds) ? noteIds : []) as string[]);
      if (ids.size === 0) return;
      const targets = openTabs.filter(
        (t) => t.type === 'note' && t.note && ids.has(t.note.id),
      );
      if (targets.length === 0) return;
      const refreshed = await Promise.all(
        targets.map(async (t) => {
          if (t.type !== 'note' || !t.note) return null;
          const note = await window.api.readNote(t.note.id);
          if (!note) return null;
          return {
            tabId: t.id,
            note,
            content: note.content,
            syncVersion: (t.syncVersion ?? 0) + 1,
          };
        }),
      );
      setOpenTabs((prev) =>
        prev.map((t) => {
          const r = refreshed.find((x) => x && x.tabId === t.id);
          if (!r || t.type !== 'note') return t;
          return {
            ...t,
            note: r.note,
            content: r.content,
            syncVersion: r.syncVersion,
          };
        }),
      );
    },
    [openTabs, refreshTree],
  );

  useEffect(() => {
    const offSettings = window.api.onSyncSettingsChanged((settings) =>
      applySyncedSettings(settings),
    );
    const offNotes = window.api.onSyncNotesChanged((noteIds) => {
      void handleSyncNotesChanged(noteIds);
    });
    return () => {
      offSettings();
      offNotes();
    };
  }, [applySyncedSettings, handleSyncNotesChanged]);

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
    'app.new-note': () => void handleCreateNote(),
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
      if (editorViewRef.current) insertImage(editorViewRef.current);
    },
  };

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
      />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          isOpen={isSidebarOpen}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
          tabs={openTabs}
          activeTabId={activeTabId}
          onSelectTab={setActiveTabId}
          onCloseTab={handleCloseTab}
        />
        <div className="min-h-0 flex-1">
          <MarkdownEditor
            activeTab={activeTab}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onContentChange={handleContentChange}
            onSave={handleSaveNote}
            saveRequest={saveRequest}
            onEditorViewReady={(view) => {
              editorViewRef.current = view;
            }}
            onRename={(noteId, newTitle) => {
              const tab = openTabs.find(
                (t) => t.type === 'note' && t.note?.id === noteId,
              );
              if (tab && tab.note) {
                void handleRenameNode(
                  { ...tab.note, type: 'note' } as TreeItem,
                  newTitle,
                );
              }
            }}
          />
        </div>
      </main>
      <SettingsModal
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        fontSettings={fontSettings}
        onChangeFontSettings={setFontSettings}
        keymapOverrides={keymapOverrides}
        onChangeKeymap={setKeymapOverrides}
        onKeymapCaptureChange={setIsKeymapCapturing}
      />
    </div>
  );
}

export default App;
