import { Plus, FolderCog, FolderPlus, Calendar } from 'lucide-react';
import { type TreeNode } from '../../../preload/index.d';
import TreeItem from './tree-item';

interface Props {
  isOpen: boolean;
  onClose: () => void;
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
}

const Sidebar = ({
  isOpen,
  onClose,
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
}: Props) => {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-md md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex transform flex-col bg-gray-900 text-white transition-all duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:inset-y-0 md:mt-0 md:translate-x-0 md:transform-none ${
          isOpen ? 'md:w-64' : 'md:w-0 md:overflow-hidden'
        }`}
      >
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-10 min-w-[16rem] shrink-0 cursor-default items-center justify-between px-4"
        >
          <span className="ml-16 text-xs font-semibold tracking-wider text-slate-400">
            <h1 className="text-xl">All Notes</h1>
          </span>
          <button
            onClick={onChangeFolder}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-[#313244] hover:text-slate-200"
            title="Change folder"
          >
            <FolderCog size={16} />
          </button>
        </div>

        {folderPath && (
          <div className="min-w-[16rem] truncate border-b border-[#313244] px-4 py-2 text-[10px] text-slate-500">
            {folderPath}
          </div>
        )}

        {folderPath && (
          <div className="flex min-w-[16rem] items-center gap-1 border-b border-[#313244] px-2 py-2">
            <button
              onClick={onCreateNote}
              className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-cyan-600 text-xs text-white transition-colors hover:bg-cyan-500"
              title="New note"
            >
              <Plus size={14} />
              <span>Note</span>
            </button>
            <button
              onClick={onCreateFolder}
              className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-[#313244] text-xs text-slate-300 transition-colors hover:bg-[#3a3a4a] hover:text-white"
              title="New folder"
            >
              <FolderPlus size={14} />
              <span>Folder</span>
            </button>
            <button
              onClick={onCreateDailyNote}
              className="flex h-7 items-center justify-center rounded-md bg-[#313244] px-2 text-slate-300 transition-colors hover:bg-[#3a3a4a] hover:text-white"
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
            />
          ))}

          {folderTree.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-600">
              <p className="text-xs">No notes found</p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
