import { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import { Header } from './components/layout/Header';
import { NoteTab } from './components/layout/NoteTab';
import { MarkdownEditor } from './components/editor/MarkdownEditor';
import { NoteSidebar } from './components/layout/NoteSidebar';
import { SettingsModal } from './components/settings/SettingsModal';
import { NewNoteModal } from './components/ui/NewNoteModal';
import { ImagePreviewModal } from './components/image/ImagePreviewModal';
import { useAppShortcuts } from './hooks/useAppShortcuts';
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
  type GitStatusResult,
} from '@/lib/types';

type ViewMode = 'editor' | 'split' | 'preview';

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'file' | 'git' | 'calendar'>(
    'file',
  );
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [folderPath, setFolderPath] = useState('');
  const [folderTree, setFolderTree] = useState<TreeNode[]>([]);
  const [openTabs, setOpenTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [gitStatus, setGitStatus] = useState<GitStatusResult | null>(null);
  const [isGitRepo, setIsGitRepo] = useState(false);
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontSettings, setFontSettings] = useState<FontSettings>(
    DEFAULT_FONT_SETTINGS,
  );
  const [vimMode, setVimMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isNewNoteModalOpen, setIsNewNoteModalOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<{
    title: string;
    path: string;
  } | null>(null);
  const settingsReadyRef = useRef(false);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeTab = openTabs.find((t) => t.id === activeTabId) ?? null;
  const selectedNote =
    activeTab?.type === 'note' && activeTab.note ? activeTab.note : null;

  const refreshTree = useCallback(async () => {
    if (!folderPath) return;
    const tree = await window.api.readDirectoryTree(folderPath);
    setFolderTree(tree);
  }, [folderPath]);

  const refreshGitStatus = useCallback(async () => {
    if (!folderPath) return;
    const isRepo = await window.api.gitCheck(folderPath);
    setIsGitRepo(isRepo);
    if (isRepo) {
      const status = await window.api.gitStatus(folderPath);
      setGitStatus(status);
    } else {
      setGitStatus(null);
    }
  }, [folderPath]);

  const loadFolder = useCallback(async (path: string) => {
    setFolderPath(path);
    setOpenTabs([]);
    setActiveTabId(null);
    const tree = await window.api.readDirectoryTree(path);
    setFolderTree(tree);
    const isRepo = await window.api.gitCheck(path);
    setIsGitRepo(isRepo);
    if (isRepo) {
      const status = await window.api.gitStatus(path);
      setGitStatus(status);
    } else {
      setGitStatus(null);
      setSidebarTab('git');
    }
  }, []);

  const handleSelectFolder = useCallback(async () => {
    const result = await window.api.selectFolder();
    if (result) {
      void window.api.updateSettings({ notesFolder: result.folderPath });
      await loadFolder(result.folderPath);
    }
  }, [loadFolder]);

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      let loaded = await window.api.readSettings();
      if (!loaded) {
        const seed = readLegacySettingsSeed();
        loaded = await window.api.updateSettings(seed);
        clearLegacySettings();
      }
      if (cancelled) return;
      hydrateDisabledPlugins(loaded.disabledPlugins);
      configurePluginPersistence((ids) => {
        void window.api.updateSettings({ disabledPlugins: ids });
      });
      const themeValid =
        loaded.themeId === DEFAULT_THEME_ID || isPluginEnabled(loaded.themeId);
      settingsReadyRef.current = true;
      setThemeId(themeValid ? loaded.themeId : DEFAULT_THEME_ID);
      setFontSettings(loaded.fontSettings);
      setVimMode(loaded.vimMode);
      if (loaded.notesFolder) {
        await loadFolder(loaded.notesFolder).catch(async () => {
          await window.api.updateSettings({ notesFolder: '' });
          if (!cancelled) {
            setFolderPath('');
            setFolderTree([]);
          }
        });
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadFolder]);

  const handleSelectNote = useCallback(
    async (note: TreeNode) => {
      const existing = openTabs.find(
        (t) => t.type === 'note' && t.note?.path === note.path,
      );
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const content = await window.api.readNote(note.path);
      const newTab: EditorTab = {
        id: `note-${Date.now()}`,
        type: 'note',
        note,
        content,
      };
      setOpenTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
    },
    [openTabs],
  );

  const handleSelectImage = useCallback((node: TreeNode) => {
    setImagePreview({ title: node.name, path: node.path });
  }, []);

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
      await window.api.saveNote(tab.note.path, content);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
      statusTimerRef.current = setTimeout(() => {
        refreshGitStatus();
      }, 100);
    },
    [openTabs, refreshGitStatus],
  );

  const handleCreateNote = useCallback(() => {
    if (!folderPath) return;
    setIsNewNoteModalOpen(true);
  }, [folderPath]);

  const handleCreateNoteConfirm = useCallback(
    async (title: string) => {
      if (!folderPath || !title.trim()) return;
      const safeTitle = title.trim().replace(/[/\\]/g, '-');
      try {
        const newNote = await window.api.createNote(folderPath, safeTitle);
        await refreshTree();
        const fullNote: TreeNode = { ...newNote, type: 'file' };
        const content = await window.api.readNote(newNote.path);
        const newTab: EditorTab = {
          id: `note-${Date.now()}`,
          type: 'note',
          note: fullNote,
          content,
        };
        setOpenTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
      } catch (err) {
        console.error('Failed to create note:', err);
      }
    },
    [folderPath, refreshTree],
  );

  const handleCreateFolder = useCallback(async () => {
    if (!folderPath) return;
    const name = `folder ${Date.now()}`;
    await window.api.createFolder(folderPath, name);
    await refreshTree();
  }, [folderPath, refreshTree]);

  const handleCreateDailyNote = useCallback(async () => {
    if (!folderPath) return;
    const dailyNote = await window.api.createDailyNote(folderPath);
    await refreshTree();
    const dailyFolderPath = `${folderPath}/daily`;
    setExpandedFolders((prev) => new Set([...prev, dailyFolderPath]));
    const fullNote: TreeNode = { ...dailyNote, type: 'file' };
    const content = await window.api.readNote(dailyNote.path);
    const newTab: EditorTab = {
      id: `daily-${Date.now()}`,
      type: 'note',
      note: fullNote,
      content,
    };
    setOpenTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }, [folderPath, refreshTree]);

  const handleCalendarSelectNote = useCallback(
    async (notePath: string) => {
      const existing = openTabs.find(
        (t) => t.type === 'note' && t.note?.path === notePath,
      );
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const name = notePath.split('/').pop()?.replace('.md', '') ?? '';
      const note: TreeNode = { name, path: notePath, type: 'file' };
      const content = await window.api.readNote(notePath);
      const newTab: EditorTab = {
        id: `note-${Date.now()}`,
        type: 'note',
        note,
        content,
      };
      setOpenTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setSidebarTab('file');
    },
    [openTabs],
  );

  const handleCalendarCreateDailyNote = useCallback(
    async (dateStr: string) => {
      if (!folderPath) return;
      const dailyNote = await window.api.createDailyNoteForDate(
        folderPath,
        dateStr,
      );
      await refreshTree();
      const dailyFolderPath = `${folderPath}/daily`;
      setExpandedFolders((prev) => new Set([...prev, dailyFolderPath]));
      const fullNote: TreeNode = { ...dailyNote, type: 'file' };
      const content = await window.api.readNote(dailyNote.path);
      const newTab: EditorTab = {
        id: `daily-${Date.now()}`,
        type: 'note',
        note: fullNote,
        content,
      };
      setOpenTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setSidebarTab('file');
    },
    [folderPath, refreshTree],
  );

  const handleDeleteNode = useCallback(
    async (node: TreeNode) => {
      if (node.type === 'folder') {
        await window.api.deleteFolder(node.path);
      } else {
        await window.api.deleteNote(node.path);
      }
      await refreshTree();
      setOpenTabs((prev) =>
        prev.filter((t) => t.type !== 'note' || t.note?.path !== node.path),
      );
    },
    [refreshTree],
  );

  const handleRenameNode = useCallback(
    async (node: TreeNode, newName: string) => {
      if (node.type === 'folder') {
        await window.api.renameFolder(node.path, newName);
      } else {
        const oldPath = node.path;
        const dirPath = oldPath.substring(0, oldPath.lastIndexOf('/'));
        const newPath = `${dirPath}/${newName}.md`;
        if (newPath === oldPath) return;
        await window.api.renameNote(oldPath, newPath);
      }
      await refreshTree();
      setOpenTabs((prev) =>
        prev.map((t) =>
          t.type === 'note' && t.note?.path === node.path
            ? { ...t, note: { ...t.note, name: newName } }
            : t,
        ),
      );
    },
    [refreshTree],
  );

  const handleToggleFolder = useCallback((path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const handleOpenDiff = useCallback(
    async (filePath: string, staged: boolean) => {
      const existing = openTabs.find(
        (t) =>
          t.type === 'diff' &&
          t.diffFilePath === filePath &&
          t.diffStaged === staged,
      );
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const diffContent = await window.api.gitDiff(
        folderPath,
        filePath,
        staged,
      );
      const newTab: EditorTab = {
        id: `diff-${Date.now()}`,
        type: 'diff',
        diffFilePath: filePath,
        diffStaged: staged,
        diffContent,
      };
      setOpenTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
    },
    [openTabs, folderPath],
  );

  const handleGitInit = useCallback(async () => {
    await window.api.gitInit(folderPath);
    await refreshGitStatus();
  }, [folderPath, refreshGitStatus]);

  const handleGitStage = useCallback(
    async (files: string[]) => {
      await window.api.gitAdd(folderPath, files);
      await refreshGitStatus();
    },
    [folderPath, refreshGitStatus],
  );

  const handleGitUnstage = useCallback(
    async (files: string[]) => {
      await window.api.gitUnstage(folderPath, files);
      await refreshGitStatus();
    },
    [folderPath, refreshGitStatus],
  );

  const handleGitCommit = useCallback(
    async (message: string) => {
      await window.api.gitCommit(folderPath, message);
      await refreshGitStatus();
    },
    [folderPath, refreshGitStatus],
  );

  const handleGitPush = useCallback(async () => {
    const result = await window.api.gitPush(folderPath);
    return result;
  }, [folderPath]);

  const handleGitPull = useCallback(async () => {
    await window.api.gitPull(folderPath);
    await refreshGitStatus();
  }, [folderPath, refreshGitStatus]);

  const handleGitAddRemote = useCallback(
    async (url: string) => {
      await window.api.gitAddRemote(folderPath, url);
    },
    [folderPath],
  );

  const handleSelectTheme = useCallback((id: string) => {
    setThemeId(id);
  }, []);

  useEffect(() => {
    applyTheme(themeId);
    if (settingsReadyRef.current) {
      void window.api.updateSettings({ themeId });
    }
  }, [themeId]);

  useEffect(() => {
    applyFontSettings(fontSettings);
    if (settingsReadyRef.current) {
      void window.api.updateSettings({ fontSettings });
    }
  }, [fontSettings]);

  useEffect(() => {
    if (settingsReadyRef.current) {
      void window.api.updateSettings({ vimMode });
    }
  }, [vimMode]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const cycleViewMode = useCallback(() => {
    setViewMode((mode) =>
      mode === 'editor' ? 'split' : mode === 'split' ? 'preview' : 'editor',
    );
  }, []);

  const switchTab = useCallback(
    (direction: 1 | -1) => {
      if (openTabs.length === 0) return;
      const idx = openTabs.findIndex((t) => t.id === activeTabId);
      const nextIndex = (idx + direction + openTabs.length) % openTabs.length;
      setActiveTabId(openTabs[nextIndex].id);
    },
    [openTabs, activeTabId],
  );

  useAppShortcuts({
    onSave: () => {
      if (activeTab && activeTab.type === 'note') {
        handleSaveNote(activeTab.id, activeTab.content);
      }
    },
    onCloseTab: () => {
      if (activeTabId) handleCloseTab(activeTabId);
    },
    onNewNote: handleCreateNote,
    onNewDailyNote: handleCreateDailyNote,
    onOpenFolder: handleSelectFolder,
    onToggleSidebar: () => setIsSidebarOpen((open) => !open),
    onOpenSettings: () => setIsSettingsOpen(true),
    onSelectSidebarTab: (tab) => {
      setIsSidebarOpen(true);
      setSidebarTab(tab);
    },
    onCycleViewMode: cycleViewMode,
    onNextTab: () => switchTab(1),
    onPrevTab: () => switchTab(-1),
    onEscape: () => {
      setIsSettingsOpen(false);
      setIsNewNoteModalOpen(false);
    },
  });

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-app-window text-app-text-primary">
      <NoteSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        sidebarTab={sidebarTab}
        onSidebarTabChange={setSidebarTab}
        folderPath={folderPath}
        folderTree={folderTree}
        selectedNote={selectedNote}
        onSelectNote={handleSelectNote}
        onSelectImage={handleSelectImage}
        onCreateNote={handleCreateNote}
        onCreateFolder={handleCreateFolder}
        onCreateDailyNote={handleCreateDailyNote}
        onDeleteNode={handleDeleteNode}
        onRenameNode={handleRenameNode}
        onChangeFolder={handleSelectFolder}
        expandedFolders={expandedFolders}
        onToggleFolder={handleToggleFolder}
        gitStatus={gitStatus}
        isGitRepo={isGitRepo}
        onGitInit={handleGitInit}
        onGitStage={handleGitStage}
        onGitUnstage={handleGitUnstage}
        onGitCommit={handleGitCommit}
        onGitPush={handleGitPush}
        onGitPull={handleGitPull}
        onGitAddRemote={handleGitAddRemote}
        onOpenDiff={handleOpenDiff}
        onRefreshGitStatus={refreshGitStatus}
        onCalendarSelectNote={handleCalendarSelectNote}
        onCalendarCreateDailyNote={handleCalendarCreateDailyNote}
      />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          isOpen={isSidebarOpen}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
        {openTabs.length > 0 && (
          <NoteTab
            tabs={openTabs}
            activeTabId={activeTabId}
            onSelectTab={setActiveTabId}
            onCloseTab={handleCloseTab}
          />
        )}
        <div className="min-h-0 flex-1">
          <MarkdownEditor
            activeTab={activeTab}
            viewMode={viewMode}
            vimEnabled={vimMode}
            notesFolder={folderPath}
            onImagesImported={() => {
              void refreshTree();
              void refreshGitStatus();
            }}
            onViewModeChange={setViewMode}
            onContentChange={handleContentChange}
            onSave={handleSaveNote}
            onRename={(notePath, newTitle) => {
              const tab = openTabs.find(
                (t) => t.type === 'note' && t.note?.path === notePath,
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
        vimMode={vimMode}
        onVimModeChange={setVimMode}
      />
      <NewNoteModal
        open={isNewNoteModalOpen}
        onClose={() => setIsNewNoteModalOpen(false)}
        onCreate={handleCreateNoteConfirm}
      />
      <ImagePreviewModal
        open={imagePreview !== null}
        title={imagePreview?.title ?? ''}
        path={imagePreview?.path ?? ''}
        onClose={() => setImagePreview(null)}
      />
    </div>
  );
}

export default App;
