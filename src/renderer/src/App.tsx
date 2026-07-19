import { useState } from 'react';

import './App.css';
import Header from './components/header';
import MarkdownEditor from './components/markdown-editor';
import NoteSidebar from './components/note-sidebar';

type ViewMode = 'editor' | 'split' | 'preview';

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<ViewMode>('editor');

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white text-slate-800">
      <NoteSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          isOpen={isSidebarOpen}
          onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
        <div className="min-h-0 flex-1">
          <MarkdownEditor viewMode={viewMode} onViewModeChange={setViewMode} />
        </div>
      </main>
    </div>
  );
}

export default App;
