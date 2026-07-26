import { useCallback, useState } from 'react';

import './App.css';
import Header from './components/header';
import MarkdownEditor from './components/markdown-editor';
import NoteSidebar from './components/note-sidebar';
import { type TreeNode } from '../../preload/index.d';

type ViewMode = 'editor' | 'split' | 'preview';

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [folderPath, setFolderPath] = useState<string>('');
  const [folderTree, setFolderTree] = useState<TreeNode[]>([]);
  const [selectedNote, setSelectedNote] = useState<TreeNode | null>(null);
  const [noteContent, setNoteContent] = useState<string>('');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());

  const refreshTree = useCallback(async () => {
    if (!folderPath) return;
    const tree = await window.api.readDirectoryTree(folderPath);
    setFolderTree(tree);
  }, [folderPath]);

  const handleSelectFolder = useCallback(async () => {
    const result = await window.api.selectFolder();
    if (result) {
      setFolderPath(result.folderPath);
      setSelectedNote(null);
      setNoteContent('');
      const tree = await window.api.readDirectoryTree(result.folderPath);
      setFolderTree(tree);
    }
  }, []);

  const handleSelectNote = useCallback(async (note: TreeNode) => {
    setSelectedNote(note);
    const content = await window.api.readNote(note.path);
    setNoteContent(content);
  }, []);

  const handleCreateNote = useCallback(async () => {
    if (!folderPath) return;
    const title = `note ${Date.now()}`;
    const newNote = await window.api.createNote(folderPath, title);
    await refreshTree();
    await handleSelectNote({ ...newNote, type: 'file' });
  }, [folderPath, refreshTree, handleSelectNote]);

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
    await handleSelectNote({ ...dailyNote, type: 'file' });
  }, [folderPath, refreshTree, handleSelectNote]);

  const handleDeleteNode = useCallback(
    async (node: TreeNode) => {
      if (node.type === 'folder') {
        await window.api.deleteFolder(node.path);
      } else {
        await window.api.deleteNote(node.path);
      }
      await refreshTree();
      if (selectedNote?.path === node.path) {
        setSelectedNote(null);
        setNoteContent('');
      }
    },
    [selectedNote, refreshTree],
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
      if (selectedNote?.path === node.path) {
        setSelectedNote({ ...node, name: newName });
      }
    },
    [selectedNote, refreshTree],
  );

  const handleSaveNote = useCallback(
    async (content: string) => {
      if (!selectedNote) return;
      await window.api.saveNote(selectedNote.path, content);
      setNoteContent(content);
    },
    [selectedNote],
  );

  const handleToggleFolder = useCallback((path: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-slate-800">
      <NoteSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        folderPath={folderPath}
        folderTree={folderTree}
        selectedNote={selectedNote}
        onSelectNote={handleSelectNote}
        onCreateNote={handleCreateNote}
        onCreateFolder={handleCreateFolder}
        onCreateDailyNote={handleCreateDailyNote}
        onDeleteNode={handleDeleteNode}
        onRenameNode={handleRenameNode}
        onChangeFolder={handleSelectFolder}
        expandedFolders={expandedFolders}
        onToggleFolder={handleToggleFolder}
      />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          isOpen={isSidebarOpen}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
        <div className="min-h-0 flex-1">
          <MarkdownEditor
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            noteTitle={selectedNote?.name ?? ''}
            content={noteContent}
            onContentChange={setNoteContent}
            onSave={handleSaveNote}
            onRename={(newTitle) => {
              if (selectedNote) {
                handleRenameNode(selectedNote, newTitle);
              }
            }}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
