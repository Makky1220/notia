import { useCallback, useState } from 'react';

import './App.css';
import Header from './components/header';
import MarkdownEditor from './components/markdown-editor';
import NoteSidebar from './components/note-sidebar';
import { type NoteFile } from '../../preload/index.d';

type ViewMode = 'editor' | 'split' | 'preview';

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [folderPath, setFolderPath] = useState<string>('');
  const [notes, setNotes] = useState<NoteFile[]>([]);
  const [selectedNote, setSelectedNote] = useState<NoteFile | null>(null);
  const [noteContent, setNoteContent] = useState<string>('');
  const [noteCount, setNoteCount] = useState<number>(0);

  const handleSelectFolder = useCallback(async () => {
    const result = await window.api.selectFolder();
    if (result) {
      setFolderPath(result.folderPath);
      setNotes(result.files);
      setNoteCount(result.files.length);
      setSelectedNote(null);
      setNoteContent('');
    }
  }, []);

  const handleSelectNote = useCallback(async (note: NoteFile) => {
    setSelectedNote(note);
    const content = await window.api.readNote(note.path);
    setNoteContent(content);
  }, []);

  const handleCreateNote = useCallback(async () => {
    if (!folderPath) return;
    const title = `note ${noteCount + 1}`;
    const newNote = await window.api.createNote(folderPath, title);
    setNotes((prev) => [...prev, newNote]);
    setNoteCount((prev) => prev + 1);
    await handleSelectNote(newNote);
  }, [folderPath, noteCount, handleSelectNote]);

  const handleDeleteNote = useCallback(
    async (note: NoteFile) => {
      await window.api.deleteNote(note.path);
      setNotes((prev) => prev.filter((n) => n.path !== note.path));
      if (selectedNote?.path === note.path) {
        setSelectedNote(null);
        setNoteContent('');
      }
    },
    [selectedNote],
  );

  const handleSaveNote = useCallback(
    async (content: string) => {
      if (!selectedNote) return;
      await window.api.saveNote(selectedNote.path, content);
      setNoteContent(content);
    },
    [selectedNote],
  );

  const handleRenameNote = useCallback(
    async (newTitle: string) => {
      if (!selectedNote || !folderPath) return;
      const newPath = `${folderPath}/${newTitle}.md`;
      if (newPath === selectedNote.path) return;
      const renamed = await window.api.renameNote(selectedNote.path, newPath);
      setNotes((prev) =>
        prev.map((n) => (n.path === selectedNote.path ? renamed : n)),
      );
      setSelectedNote(renamed);
    },
    [selectedNote, folderPath],
  );

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-slate-800">
      <NoteSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        folderPath={folderPath}
        notes={notes}
        selectedNote={selectedNote}
        onSelectNote={handleSelectNote}
        onCreateNote={handleCreateNote}
        onDeleteNote={handleDeleteNote}
        onChangeFolder={handleSelectFolder}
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
            onRename={handleRenameNote}
          />
        </div>
      </main>
    </div>
  );
}

export default App;
