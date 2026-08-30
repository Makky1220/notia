import { useState } from 'react';
import {
  Plus,
  Folder,
  FolderCog,
  FolderPlus,
  Calendar,
  GitBranch,
  Settings,
} from 'lucide-react';
import { type TreeNode, type GitStatusResult } from '@/lib/types';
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
  onSelectImage?: (node: TreeNode) => void;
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
  onSelectImage,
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
            data-tauri-drag-region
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
          <Button
            variant="icon"
            size="sm"
            onClick={onChangeFolder}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            title="Change folder"
          >
            <FolderCog size={16} />
          </Button>
        </div>

        {sidebarTab === 'file' && (
          <>
            {folderPath && (
              <div className="flex min-w-[16rem] items-center gap-1 border-b border-app-border-strong px-2 py-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onCreateNote}
                  title="New note"
                >
                  <Plus size={14} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onCreateFolder}
                  title="New folder"
                >
                  <FolderPlus size={14} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onCreateDailyNote}
                  title="Today's daily note"
                >
                  <Calendar size={14} />
                </Button>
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
                  onSelectImage={onSelectImage}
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

        <div className="flex min-w-[16rem] shrink-0 items-center justify-between gap-2 border-t border-app-border-strong px-3 py-2">
          <span
            className="min-w-0 flex-1 truncate text-[10px] text-app-text-muted"
            title={folderPath}
          >
            {folderPath}
          </span>
          <Button
            variant="icon"
            size="sm"
            onClick={onOpenSettings}
            title="Settings"
          >
            <Settings size={16} />
          </Button>
        </div>

        {contextMenu && (
          <ContextMenu
            position={contextMenu.position}
            items={[
              ...(contextMenu.node.type !== 'image'
                ? [
                    {
                      label: 'Rename',
                      onClick: () => setRenameTarget(contextMenu.node.path),
                    },
                  ]
                : []),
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
