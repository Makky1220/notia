import { useState } from 'react';
import {
  Plus,
  Folder,
  FolderCog,
  FolderPlus,
  Calendar,
  GitBranch,
} from 'lucide-react';
import { type TreeNode, type GitStatusResult } from '#preload/index.d';
import TreeItem from './tree-item';
import ContextMenu from './context-menu';
import GitPanel from './git-panel';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sidebarTab: 'file' | 'git';
  onSidebarTabChange: (tab: 'file' | 'git') => void;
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
}

const Sidebar = ({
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
}: Props) => {
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    node: TreeNode;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);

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
            className="ml-14 flex flex-1 gap-0"
          >
            <button
              onClick={() => onSidebarTabChange('file')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-t transition-colors ${
                sidebarTab === 'file'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : 'text-app-text-muted hover:text-app-text-secondary'
              }`}
            >
              <Folder size={14} />
            </button>
            <button
              onClick={() => onSidebarTabChange('git')}
              className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-t transition-colors ${
                sidebarTab === 'git'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : 'text-app-text-muted hover:text-app-text-secondary'
              }`}
            >
              <GitBranch size={14} />
            </button>
          </div>
          <button
            onClick={onChangeFolder}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="rounded p-1.5 text-app-text-muted transition-colors hover:bg-app-selection hover:text-app-text-secondary"
            title="Change folder"
          >
            <FolderCog size={16} />
          </button>
        </div>

        {sidebarTab === 'file' ? (
          <>
            {folderPath && (
              <div className="min-w-[16rem] truncate border-b border-app-border-strong px-4 py-2 text-[10px] text-app-text-muted">
                {folderPath}
              </div>
            )}

            {folderPath && (
              <div className="flex min-w-[16rem] items-center gap-1 border-b border-app-border-strong px-2 py-2">
                <button
                  onClick={onCreateNote}
                  className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-app-accent-active text-xs text-app-accent-fg transition-colors hover:bg-app-accent-hover"
                  title="New note"
                >
                  <Plus size={14} />
                  <span>Note</span>
                </button>
                <button
                  onClick={onCreateFolder}
                  className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-app-selection text-xs text-app-text-secondary transition-colors hover:bg-app-hover-strong hover:text-app-text-primary"
                  title="New folder"
                >
                  <FolderPlus size={14} />
                  <span>Folder</span>
                </button>
                <button
                  onClick={onCreateDailyNote}
                  className="flex h-7 items-center justify-center rounded-md bg-app-selection px-2 text-app-text-secondary transition-colors hover:bg-app-hover-strong hover:text-app-text-primary"
                  title="Today's daily note"
                >
                  <Calendar size={14} />
                </button>
              </div>
            )}

            <div className="min-w-[16rem] flex-1 overflow-y-auto px-2 py-1">
              {folderTree.map((node) => (
                <TreeItem
                  key={node.path}
                  node={node}
                  depth={0}
                  selectedNote={selectedNote}
                  onSelectNote={onSelectNote}
                  onDeleteNode={onDeleteNode}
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
            </div>
          </>
        ) : (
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

export default Sidebar;
