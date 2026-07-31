import {
  Menu,
  X,
  Code,
  Columns2,
  Eye,
  FileText,
  GitCompare,
  Settings,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
  onOpenSettings: () => void;
}

const Header = ({
  isOpen,
  onMenuClick,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  viewMode,
  onViewModeChange,
  onOpenSettings,
}: Props) => {
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsMac(navigator.userAgent.includes('Mac'));
    }
  }, []);

  const iconButtonClass = (active: boolean) =>
    `rounded p-1.5 transition-colors ${
      active
        ? 'bg-app-info/20 text-app-info'
        : 'text-app-text-muted hover:text-app-text-secondary hover:bg-app-surface-hover'
    }`;

  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className="flex h-9 shrink-0 items-center border-b border-app-border bg-app-base select-none"
    >
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className={`flex w-10 items-center justify-center shrink-0 ${
          !isOpen && isMac ? 'ml-20' : ''
        }`}
      >
        <button
          onClick={onMenuClick}
          className="rounded p-1.5 text-app-text-muted transition-colors hover:bg-app-surface-hover hover:text-app-text-secondary focus:outline-none"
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
            className={`group flex shrink-0 cursor-pointer items-center gap-1.5 border-r border-app-border px-3 py-1.5 text-xs transition-colors ${
              tab.id === activeTabId
                ? 'bg-app-bg text-app-text-primary'
                : 'text-app-text-muted hover:bg-app-surface-hover hover:text-app-text-secondary'
            }`}
          >
            {tab.type === 'diff' ? (
              <GitCompare size={14} className="shrink-0 text-app-warning" />
            ) : (
              <FileText size={14} className="shrink-0 text-app-accent" />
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
              className="ml-1 rounded p-1 opacity-0 transition-opacity hover:bg-app-hover-strong group-hover:opacity-100"
            >
              <X size={14} />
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
          className={iconButtonClass(viewMode === 'editor')}
          title="Editor view"
        >
          <Code size={18} />
        </button>
        <button
          onClick={() => onViewModeChange('split')}
          className={iconButtonClass(viewMode === 'split')}
          title="Split view"
        >
          <Columns2 size={18} />
        </button>
        <button
          onClick={() => onViewModeChange('preview')}
          className={iconButtonClass(viewMode === 'preview')}
          title="Preview view"
        >
          <Eye size={18} />
        </button>
        <div className="mx-1 h-4 w-px bg-app-border-strong" />
        <button
          onClick={onOpenSettings}
          className="rounded p-1.5 text-app-text-muted transition-colors hover:bg-app-surface-hover hover:text-app-text-secondary"
          title="Settings"
        >
          <Settings size={18} />
        </button>
      </div>
    </header>
  );
};

export default Header;
