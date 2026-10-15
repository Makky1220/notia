import { Menu, X, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { type EditorTab } from '#preload/index.d';

import { displayNoteTitle } from '../../../lib/note-title';
import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  tabs: EditorTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
}

export const Header = ({
  isOpen,
  onMenuClick,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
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
      className="flex h-9 shrink-0 items-center gap-1 border-b border-app-border bg-app-base pr-2 select-none"
    >
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className={`flex shrink-0 items-center justify-center pl-2 ${
          !isOpen && isMac ? 'ml-18' : ''
        }`}
      >
        <Button variant="icon" size="sm" onClick={onMenuClick}>
          <Menu size={18} />
        </Button>
      </div>
      {/* ヘッダーの空きは drag のまま残す。子（タブ列）が親の drag を
          塞がないよう、このラッパーにも明示的に drag を付ける。 */}
      <div
        style={{ WebkitAppRegion: 'drag' } as any}
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1"
      >
        {tabs.length > 0 && (
          // タブ列は内容幅（上限は残り幅）に縮め、no-drag はその箱だけに
          // 付ける。右側の空きは上の drag ラッパーのまま移動できる。
          <div
            key={tab.id}
            onClick={() => onSelectTab(tab.id)}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className={`group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${
              tab.id === activeTabId
                ? 'bg-app-surface text-app-text-primary shadow-[var(--app-shadow-sm)]'
                : 'text-app-text-secondary hover:bg-app-surface-hover hover:text-app-text-primary'
            }`}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="flex max-w-full min-w-0 items-center gap-1 overflow-x-auto py-1"
          >
            {tabs.map((tab) => (
              <div
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${
                  tab.id === activeTabId
                    ? 'bg-app-surface text-app-text-primary shadow-[var(--app-shadow-sm)]'
                    : 'text-app-text-secondary hover:bg-app-surface-hover hover:text-app-text-primary'
                }`}
              >
                <FileText size={13} className="shrink-0 text-app-accent" />
                <span className="max-w-32 truncate">
                  {displayNoteTitle(tab.note?.title)}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  aria-label="Close tab"
                  className="ml-0.5 rounded p-0.5 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-app-surface-hover"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </header>
  );
};
