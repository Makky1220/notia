import { Menu, X, FileText, GitCompare, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { type EditorTab } from '#preload/index.d';

import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  tabs: EditorTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onOpenSettings: () => void;
}

export const Header = ({
  onMenuClick,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onOpenSettings,
}: Props) => {
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsMac(navigator.userAgent.includes('Mac'));
    }
  }, []);

  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className="flex h-9 shrink-0 items-center border-b border-app-border bg-app-base select-none"
    >
      {isMac && (
        <div className="w-[70px] shrink-0" />
      )}
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="flex w-10 items-center justify-center shrink-0"
      >
        <Button variant="icon" size="sm" onClick={onMenuClick}>
          <Menu size={18} />
        </Button>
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
        <Button
          variant="icon"
          size="sm"
          onClick={onOpenSettings}
          title="Settings"
        >
          <Settings size={18} />
        </Button>
      </div>
    </header>
  );
};
