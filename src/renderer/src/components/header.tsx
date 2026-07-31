import {
  Menu,
  X,
  Code,
  Columns2,
  Eye,
  FileText,
  GitCompare,
} from 'lucide-react';
import { type EditorTab, type ViewMode } from '#preload/index.d';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  tabs: EditorTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

const Header = ({
  isOpen: _isOpen,
  onMenuClick,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  viewMode,
  onViewModeChange,
}: Props) => {
  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className="flex h-9 shrink-0 items-center bg-[#181a1f] border-b border-[#1e222b] select-none"
    >
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="flex w-10 items-center justify-center shrink-0"
      >
        <button
          onClick={onMenuClick}
          className="rounded p-1.5 hover:bg-[#21252b] focus:outline-none text-[#5c6370] hover:text-[#abb2bf]"
        >
          <Menu size={18} />
        </button>
      </div>
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="flex min-w-0 flex-1 items-center overflow-x-auto"
      >
        {tabs.map((tab) => (
          <div
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            className={`group flex shrink-0 cursor-pointer items-center gap-1.5 border-r border-[#1e222b] px-3 py-1.5 text-xs transition-colors ${
              tab.id === activeTabId
                ? 'bg-[#282c34] text-[#cdd6f4]'
                : 'text-[#5c6370] hover:bg-[#21252b] hover:text-[#abb2bf]'
            }`}
          >
            {tab.type === 'diff' ? (
              <GitCompare size={14} className="shrink-0 text-yellow-500" />
            ) : (
              <FileText size={14} className="shrink-0 text-cyan-500" />
            )}
            <span className="truncate max-w-32">
              {tab.type === 'diff'
                ? `Diff: ${tab.diffFilePath?.split('/').pop()}`
                : tab.note?.name}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCloseTab(tab.id);
              }}
              className="ml-1 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[#3a3a4a]"
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="flex shrink-0 items-center gap-0.5 px-2"
      >
        <button
          onClick={() => onViewModeChange('editor')}
          className={`rounded p-1 transition-colors ${
            viewMode === 'editor'
              ? 'bg-blue-600/20 text-blue-400'
              : 'text-[#5c6370] hover:text-[#abb2bf] hover:bg-[#21252b]'
          }`}
          title="Editor view"
        >
          <Code size={15} />
        </button>
        <button
          onClick={() => onViewModeChange('split')}
          className={`rounded p-1 transition-colors ${
            viewMode === 'split'
              ? 'bg-blue-600/20 text-blue-400'
              : 'text-[#5c6370] hover:text-[#abb2bf] hover:bg-[#21252b]'
          }`}
          title="Split view"
        >
          <Columns2 size={15} />
        </button>
        <button
          onClick={() => onViewModeChange('preview')}
          className={`rounded p-1 transition-colors ${
            viewMode === 'preview'
              ? 'bg-blue-600/20 text-blue-400'
              : 'text-[#5c6370] hover:text-[#abb2bf] hover:bg-[#21252b]'
          }`}
          title="Preview view"
        >
          <Eye size={15} />
        </button>
      </div>
    </header>
  );
};

export default Header;
