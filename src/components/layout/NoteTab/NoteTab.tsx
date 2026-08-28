import { EditorTab } from '@/lib/types';
import { FileText, GitCompare, X } from 'lucide-react';

interface Props {
  tabs: EditorTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
}

export const NoteTab = ({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
}: Props) => {
  return (
    <div className="flex h-9 shrink-0 items-center border-b border-app-border bg-app-base select-none">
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
  );
};
