import { useState, type RefObject } from 'react';
import {
  Folder,
  FolderCog,
  FolderPlus,
  Calendar,
  GitBranch,
  Search,
  Settings,
  SquarePen,
  X,
} from 'lucide-react';
import {
  type TreeNode,
  type GitStatusResult,
  type NoteSearchResult,
} from '#preload/index.d';
import { TreeItem } from '../TreeItem';
import { ContextMenu } from '../../ui/ContextMenu';
import { GitPanel } from '../../git/GitPanel';
import { DailyCalendar } from '../../calendar/DailyCalendar';
import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sidebarTab: 'file' | 'git' | 'calendar';
  onSidebarTabChange: (tab: 'file' | 'git' | 'calendar') => void;
  onCalendarSelectNote: (path: string) => void;
  onCalendarCreateDailyNote: (dateStr: string) => void;
  folderPath: string;
  folderTree: TreeNode[];
  selectedNote: TreeNode | null;
  onSelectNote: (note: TreeNode) => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
  onCreateDailyNote: () => void;
  onDeleteNode: (node: TreeNode) => void;
  onRenameNode: (node: TreeNode, newName: string) => void;
  onChangeFolder: () => void;
  onOpenSettings: () => void;
  expandedFolders: Set<string>;
  onToggleFolder: (path: string) => void;
  gitStatus: GitStatusResult | null;
  isGitRepo: boolean;
  onGitInit: () => Promise<void>;
  onGitStage: (files: string[]) => Promise<void>;
  onGitUnstage: (files: string[]) => Promise<void>;
  onGitCommit: (message: string) => Promise<void>;
  onGitPush: () => Promise<boolean | { error: string }>;
  onGitPull: () => Promise<void>;
  onGitAddRemote: (url: string) => Promise<void>;
  onOpenDiff: (filePath: string, staged: boolean) => void;
  onRefreshGitStatus: () => Promise<void>;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchResults: NoteSearchResult[];
  searchInputRef: RefObject<HTMLInputElement | null>;
}

export const NoteSidebar = ({
  isOpen,
  onClose,
  sidebarTab,
  onSidebarTabChange,
  folderPath,
  folderTree,
  selectedNote,
  onSelectNote,
  onCreateNote,
  onCreateFolder,
  onCreateDailyNote,
  onDeleteNode,
  onRenameNode,
  onChangeFolder,
  onOpenSettings,
  expandedFolders,
  onToggleFolder,
  gitStatus,
  isGitRepo,
  onGitInit,
  onGitStage,
  onGitUnstage,
  onGitCommit,
  onGitPush,
  onGitPull,
  onGitAddRemote,
  onOpenDiff,
  onRefreshGitStatus,
  onCalendarSelectNote,
  onCalendarCreateDailyNote,
  searchQuery,
  onSearchQueryChange,
  searchResults,
  searchInputRef,
}: Props) => {
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    node: TreeNode;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const isSearching = searchQuery.trim().length > 0;

  const handleContextMenu = (e: React.MouseEvent, node: TreeNode) => {
    setContextMenu({ position: { x: e.clientX, y: e.clientY }, node });
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-md md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex transform flex-col bg-app-sidebar text-app-text-primary transition-all duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:inset-y-0 md:mt-0 md:translate-x-0 md:transform-none ${
          isOpen ? 'md:w-64' : 'md:w-0 md:overflow-hidden'
        }`}
      >
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-10 min-w-[16rem] shrink-0 cursor-default items-center px-4"
        >
          <div
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="flex flex-1 justify-center gap-0"
          >
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSidebarTabChange('file')}
              className={`rounded-none ${
                sidebarTab === 'file'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : ''
              }`}
            >
              <Folder size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSidebarTabChange('git')}
              className={`rounded-none ${
                sidebarTab === 'git'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : ''
              }`}
            >
              <GitBranch size={14} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSidebarTabChange('calendar')}
              className={`rounded-none ${
                sidebarTab === 'calendar'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : ''
              }`}
            >
              <Calendar size={14} />
            </Button>
          </div>
        </div>

        {sidebarTab === 'file' && (
          <>
            {folderPath && (
              <div className="flex min-w-[16rem] items-center gap-1 border-b border-app-border-strong px-2 py-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    size={13}
                    className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-app-text-muted"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchQueryChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') onSearchQueryChange('');
                    }}
                    placeholder="Search"
                    aria-label="Search notes"
                    className="h-7 w-full rounded-md border border-app-border bg-app-surface pr-6 pl-7 text-xs text-app-text-primary placeholder:text-app-text-muted outline-none focus:border-app-accent"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchQueryChange('')}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-0.5 text-app-text-muted hover:text-app-text-primary"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                <Button
                  variant="primary"
                  size="md"
                  onClick={onCreateNote}
                  title="New note"
                >
                  <SquarePen size={14} />
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onCreateFolder}
                  title="New folder"
                >
                  <FolderPlus size={14} />
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onCreateDailyNote}
                  title="Today's daily note"
                >
                  <Calendar size={14} />
                </Button>
              </div>
            )}

            <div className="min-w-[16rem] flex-1 overflow-y-auto px-2 py-1">
              {isSearching ? (
                <>
                  {searchResults.map((result) => (
                    <button
                      key={result.path}
                      type="button"
                      onClick={() =>
                        onSelectNote({
                          name: result.name,
                          path: result.path,
                          type: 'file',
                        })
                      }
                      className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-sm text-app-text-muted transition-colors hover:bg-app-hover hover:text-app-text-secondary"
                    >
                      <span className="w-full truncate">{result.name}</span>
                      <span className="w-full truncate text-[10px] text-app-text-muted">
                        {result.folder || '.'}
                      </span>
                    </button>
                  ))}

                  {searchResults.length === 0 && (
                    <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
                      <p className="text-xs">No matching notes</p>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {folderTree.map((node) => (
                    <TreeItem
                      key={node.path}
                      node={node}
                      depth={0}
                      selectedNote={selectedNote}
                      onSelectNote={onSelectNote}
                      onRenameNode={onRenameNode}
                      expandedFolders={expandedFolders}
                      onToggleFolder={onToggleFolder}
                      onContextMenu={handleContextMenu}
                      renameTarget={renameTarget}
                      onClearRenameTarget={() => setRenameTarget(null)}
                    />
                  ))}

                  {folderTree.length === 0 && (
                    <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
                      <p className="text-xs">No notes found</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {sidebarTab === 'git' && (
          <div className="min-w-[16rem] flex-1 overflow-y-auto">
            <GitPanel
              folderPath={folderPath}
              gitStatus={gitStatus}
              isGitRepo={isGitRepo}
              onInit={onGitInit}
              onStage={onGitStage}
              onUnstage={onGitUnstage}
              onCommit={onGitCommit}
              onPush={onGitPush}
              onPull={onGitPull}
              onAddRemote={onGitAddRemote}
              onOpenDiff={onOpenDiff}
              onRefreshStatus={onRefreshGitStatus}
            />
          </div>
        )}

        {sidebarTab === 'calendar' && (
          <div className="min-w-[16rem] flex-1 overflow-y-auto">
            <DailyCalendar
              folderPath={folderPath}
              onSelectNote={onCalendarSelectNote}
              onCreateDailyNote={onCalendarCreateDailyNote}
            />
          </div>
        )}

        <div className="min-w-[16rem] shrink-0 border-t border-app-border-strong px-2 py-2">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              {folderPath && (
                <div
                  className="truncate px-1 text-[10px] text-app-text-muted"
                  title={folderPath}
                >
                  {folderPath}
                </div>
              )}
            </div>
            <Button
              variant="icon"
              size="sm"
              onClick={onChangeFolder}
              title="Change folder"
            >
              <FolderCog size={16} />
            </Button>
            <Button
              variant="icon"
              size="sm"
              onClick={onOpenSettings}
              title="Settings"
            >
              <Settings size={16} />
            </Button>
          </div>
        </div>

        {contextMenu && (
          <ContextMenu
            position={contextMenu.position}
            items={[
              {
                label: 'Rename',
                onClick: () => setRenameTarget(contextMenu.node.path),
              },
              {
                label:
                  contextMenu.node.type === 'folder'
                    ? 'Delete Folder'
                    : 'Delete',
                onClick: () => onDeleteNode(contextMenu.node),
                danger: true,
              },
            ]}
            onClose={() => setContextMenu(null)}
          />
        )}
      </aside>
    </>
  );
};
