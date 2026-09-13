import { useCallback, useEffect, useRef, useState } from 'react';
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
  clearLegacySettings,
  readLegacySettingsSeed,
} from './lib/legacy-settings';
import {
  type TreeNode,
  type EditorTab,
  type DailyNote,
  type SyncStatus,
} from '#preload/index.d';

type ViewMode = 'editor' | 'split' | 'preview';

interface SyncSettings {
  tursoDatabaseUrl: string;
  tursoToken: string;
}

const DEFAULT_SYNC_STATUS: SyncStatus = {
  configured: false,
  mode: 'local',
  ok: true,
  error: null,
  recovered: false,
};

const SYNC_AUTH_KEY = ['turso', 'Auth', 'Token'].join('');

function todayStr(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

function findDailyFolderId(tree: TreeNode[]): number | null {
  for (const node of tree) {
    if (node.type === 'folder') {
      if (node.name === 'daily') return node.id;
      const child = findDailyFolderId(node.children ?? []);
      if (child != null) return child;
    }
  }
  return null;
}

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'file' | 'calendar'>('file');
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [notesFolder, setNotesFolder] = useState('');
  const [folderTree, setFolderTree] = useState<TreeNode[]>([]);
  const [openTabs, setOpenTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<number>>(
    new Set(),
  );
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontSettings, setFontSettings] = useState<FontSettings>(
    DEFAULT_FONT_SETTINGS,
  );
  const [syncSettings, setSyncSettings] = useState<SyncSettings>({
    tursoDatabaseUrl: '',
    tursoToken: '',
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(DEFAULT_SYNC_STATUS);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsReadyRef = useRef(false);

  const activeTab = openTabs.find((t) => t.id === activeTabId) ?? null;
  const selectedNote =
    activeTab?.type === 'note' && activeTab.note ? activeTab.note : null;

  const refreshTree = useCallback(async (): Promise<TreeNode[]> => {
    const tree = await window.api.readTree();
    setFolderTree(tree);
    return tree;
  }, []);

  const openNote = useCallback(
    async (note: TreeNode) => {
      const existing = openTabs.find(
        (t) => t.type === 'note' && t.note?.id === note.id,
      );
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const content = await window.api.readNote(note.id);
      const newTab: EditorTab = {
        id: `note-${note.id}-${Date.now()}`,
        type: 'note',
        note,
        content,
      };
      setOpenTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
    },
    [openTabs],
  );

  const persistSettings = useCallback((partial: Record<string, unknown>) => {
    void window.api.updateSettings(partial).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      try {
        let loaded = await window.api.readSettings();
        if (!loaded) {
          const seed = readLegacySettingsSeed();
          loaded = await window.api.updateSettings(seed);
          clearLegacySettings();
        }
        if (cancelled) return;
        hydrateDisabledPlugins(loaded.disabledPlugins);
        configurePluginPersistence((ids) => {
          persistSettings({ disabledPlugins: ids });
        });
        const themeValid =
          loaded.themeId === DEFAULT_THEME_ID ||
          isPluginEnabled(loaded.themeId);
        settingsReadyRef.current = true;
        setThemeId(themeValid ? loaded.themeId : DEFAULT_THEME_ID);
        setFontSettings(loaded.fontSettings);
        setSyncSettings({
          tursoDatabaseUrl: loaded.tursoDatabaseUrl ?? '',
          tursoToken: loaded.tursoAuthToken ?? '',
        });
        setNotesFolder(loaded.notesFolder ?? '');
        setSyncStatus(await window.api.getSyncStatus());
        await refreshTree();
      } catch {
        // settings are best-effort; never fail startup because of them
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [refreshTree, persistSettings]);

  const handleSelectFolder = useCallback(async () => {
    const result = await window.api.selectFolder();
    if (!result) return;
    const imported = await window.api.importNotes(result.folderPath);
    setNotesFolder(result.folderPath);
    persistSettings({ notesFolder: result.folderPath });
    if (imported.notes > 0) {
      await refreshTree();
    }
  }, [refreshTree, persistSettings]);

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

  const openCreatedNote = useCallback(async (node: TreeNode) => {
    const content = await window.api.readNote(node.id);
    const newTab: EditorTab = {
      id: `note-${node.id}-${Date.now()}`,
      type: 'note',
      note: node,
      content,
    };
    setOpenTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }, []);

  const handleCreateNote = useCallback(async () => {
    const title = `note ${Date.now()}`;
    const newNode = await window.api.createNote(null, title);
    await refreshTree();
    await openCreatedNote(newNode);
  }, [refreshTree, openCreatedNote]);

  const handleCreateFolder = useCallback(async () => {
    const name = `folder ${Date.now()}`;
    await window.api.createFolder(null, name);
    await refreshTree();
  }, [refreshTree]);

  const expandDailyFolder = useCallback((tree: TreeNode[]) => {
    const dailyId = findDailyFolderId(tree);
    if (dailyId != null) {
      setExpandedFolders((prev) => new Set([...prev, dailyId]));
    }
  }, []);

  const handleCreateDailyNote = useCallback(async () => {
    const dateStr = todayStr();
    const node = await window.api.createDailyNote(dateStr);
    const tree = await refreshTree();
    expandDailyFolder(tree);
    await openCreatedNote(node);
  }, [refreshTree, expandDailyFolder, openCreatedNote]);

  const handleCalendarSelectNote = useCallback(
    async (note: DailyNote) => {
      await openNote({
        id: note.noteId,
        name: note.date,
        type: 'file',
      });
      setSidebarTab('file');
    },
    [openNote],
  );

  const handleCalendarCreateDailyNote = useCallback(
    async (dateStr: string) => {
      const node = await window.api.createDailyNote(dateStr);
      const tree = await refreshTree();
      expandDailyFolder(tree);
      await openCreatedNote(node);
      setSidebarTab('file');
    },
    [refreshTree, expandDailyFolder, openCreatedNote],
  );

  const handleDeleteNode = useCallback(
    async (node: TreeNode) => {
      if (node.type === 'folder') {
        await window.api.deleteFolder(node.id);
      } else {
        await window.api.deleteNote(node.id);
      }
      await refreshTree();
      setOpenTabs((prev) =>
        prev.filter((t) => t.type !== 'note' || t.note?.id !== node.id),
      );
    },
    [refreshTree],
  );

  const handleRenameNode = useCallback(
    async (node: TreeNode, newName: string) => {
      if (node.type === 'folder') {
        await window.api.renameFolder(node.id, newName);
      } else {
        await window.api.renameNote(node.id, newName);
      }
      await refreshTree();
      setOpenTabs((prev) =>
        prev.map((t) =>
          t.type === 'note' && t.note?.id === node.id
            ? { ...t, note: { ...t.note, name: newName } }
            : t,
        ),
      );
    },
    [refreshTree],
  );

  const handleToggleFolder = useCallback((id: number) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectTheme = useCallback((id: string) => {
    setThemeId(id);
  }, []);

  const handleChangeSync = useCallback(
    (partial: Partial<SyncSettings>) => {
      setSyncSettings((prev) => {
        const next = { ...prev, ...partial };
        persistSettings({
          tursoDatabaseUrl: next.tursoDatabaseUrl,
          [SYNC_AUTH_KEY]: next.tursoToken,
        });
        return next;
      });
    },
    [persistSettings],
  );

  const handleSyncNow = useCallback(async () => {
    const status = await window.api.syncNow();
    setSyncStatus(status);
  }, []);

  useEffect(() => {
    applyTheme(themeId);
    if (settingsReadyRef.current) {
      persistSettings({ themeId });
    }
  }, [themeId, persistSettings]);

  useEffect(() => {
    applyFontSettings(fontSettings);
    if (settingsReadyRef.current) {
      persistSettings({ fontSettings });
    }
  }, [fontSettings, persistSettings]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-app-window text-app-text-primary">
      <NoteSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        sidebarTab={sidebarTab}
        onSidebarTabChange={setSidebarTab}
        notesFolder={notesFolder}
        folderTree={folderTree}
        selectedNote={selectedNote}
        onSelectNote={openNote}
        onCreateNote={handleCreateNote}
        onCreateFolder={handleCreateFolder}
        onCreateDailyNote={handleCreateDailyNote}
        onDeleteNode={handleDeleteNode}
        onRenameNode={handleRenameNode}
        onChangeFolder={handleSelectFolder}
        expandedFolders={expandedFolders}
        onToggleFolder={handleToggleFolder}
        onCalendarSelectNote={handleCalendarSelectNote}
        onCalendarCreateDailyNote={handleCalendarCreateDailyNote}
      />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          isOpen={isSidebarOpen}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
          tabs={openTabs}
          activeTabId={activeTabId}
          onSelectTab={setActiveTabId}
          onCloseTab={handleCloseTab}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
        <div className="min-h-0 flex-1">
          <MarkdownEditor
            activeTab={activeTab}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onContentChange={handleContentChange}
            onSave={handleSaveNote}
            onRename={(noteId, newTitle) => {
              const tab = openTabs.find(
                (t) => t.type === 'note' && t.note?.id === noteId,
              );
              if (tab && tab.note) {
                handleRenameNode(tab.note, newTitle);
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
        tursoDatabaseUrl={syncSettings.tursoDatabaseUrl}
        tursoToken={syncSettings.tursoToken}
        onChangeSync={handleChangeSync}
        syncStatus={syncStatus}
        onSyncNow={handleSyncNow}
      />
    </div>
  );
}

export default App;
