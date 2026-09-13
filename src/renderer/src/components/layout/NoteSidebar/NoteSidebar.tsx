import { useState } from 'react';
import { Plus, Folder, FolderCog, FolderPlus, Calendar } from 'lucide-react';
import { type DailyNote, type TreeNode } from '#preload/index.d';
import { TreeItem } from '../TreeItem';
import { treeNodeKey } from '../treeNodeKey';
import { ContextMenu } from '../../ui/ContextMenu';
import { DailyCalendar } from '../../calendar/DailyCalendar';
import { Button } from '../../ui/Button';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  sidebarTab: 'file' | 'calendar';
  onSidebarTabChange: (tab: 'file' | 'calendar') => void;
  onCalendarSelectNote: (note: DailyNote) => void;
  onCalendarCreateDailyNote: (dateStr: string) => void;
  notesFolder: string;
  folderTree: TreeNode[];
  selectedNote: TreeNode | null;
  onSelectNote: (note: TreeNode) => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
  onCreateDailyNote: () => void;
  onDeleteNode: (node: TreeNode) => void;
  onRenameNode: (node: TreeNode, newName: string) => void;
  onChangeFolder: () => void;
  expandedFolders: Set<number>;
  onToggleFolder: (id: number) => void;
}

export const NoteSidebar = ({
  isOpen,
  onClose,
  sidebarTab,
  onSidebarTabChange,
  notesFolder,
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
  onCalendarSelectNote,
  onCalendarCreateDailyNote,
}: Props) => {
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    node: TreeNode;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<number | null>(null);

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
            title={notesFolder ? 'Import a different folder' : 'Import notes'}
          >
            <FolderCog size={16} />
          </Button>
        </div>

        {sidebarTab === 'file' && (
          <>
            {notesFolder && (
              <div className="min-w-[16rem] truncate border-b border-app-border-strong px-4 py-2 text-[10px] text-app-text-muted">
                {notesFolder}
              </div>
            )}

            {notesFolder && (
              <div className="flex min-w-[16rem] items-center gap-1 border-b border-app-border-strong px-2 py-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={onCreateNote}
                  className="flex-1"
                  title="New note"
                >
                  <Plus size={14} />
                  <span>Note</span>
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onCreateFolder}
                  className="flex-1"
                  title="New folder"
                >
                  <FolderPlus size={14} />
                  <span>Folder</span>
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
              {folderTree.map((node) => (
                <TreeItem
                  key={treeNodeKey(node)}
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
                  <p className="text-xs">
                    {notesFolder ? 'No notes found' : 'No notes imported'}
                  </p>
                </div>
              )}
            </div>
          </>
        )}

        {sidebarTab === 'calendar' && (
          <div className="min-w-[16rem] flex-1 overflow-y-auto">
            <DailyCalendar
              onSelectNote={onCalendarSelectNote}
              onCreateDailyNote={onCalendarCreateDailyNote}
            />
          </div>
        )}

        {contextMenu && (
          <ContextMenu
            position={contextMenu.position}
            items={[
              {
                label: 'Rename',
                onClick: () => setRenameTarget(contextMenu.node.id),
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
