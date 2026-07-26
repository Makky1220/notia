import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileText,
  Trash2,
} from 'lucide-react';
import { type TreeNode } from '../../../preload/index.d';

interface Props {
  node: TreeNode;
  depth: number;
  selectedNote: TreeNode | null;
  onSelectNote: (note: TreeNode) => void;
  onDeleteNote: (node: TreeNode) => void;
  expandedFolders: Set<string>;
  onToggleFolder: (path: string) => void;
}

const TreeItem = ({
  node,
  depth,
  selectedNote,
  onSelectNote,
  onDeleteNote,
  expandedFolders,
  onToggleFolder,
}: Props) => {
  const isExpanded = expandedFolders.has(node.path);
  const isSelected = selectedNote?.path === node.path;
  const paddingLeft = `${depth * 12 + 8}px`;

  if (node.type === 'folder') {
    return (
      <div>
        <div
          className="group flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-[#262637] text-slate-400 hover:text-slate-200"
          style={{ paddingLeft }}
          onClick={() => onToggleFolder(node.path)}
        >
          {isExpanded ? (
            <ChevronDown size={14} className="shrink-0" />
          ) : (
            <ChevronRight size={14} className="shrink-0" />
          )}
          {isExpanded ? (
            <FolderOpen size={14} className="shrink-0 text-cyan-400" />
          ) : (
            <Folder size={14} className="shrink-0 text-cyan-400" />
          )}
          <span className="truncate">{node.name}</span>
        </div>
        {isExpanded && node.children && (
          <div>
            {node.children.map((child) => (
              <TreeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedNote={selectedNote}
                onSelectNote={onSelectNote}
                onDeleteNote={onDeleteNote}
                expandedFolders={expandedFolders}
                onToggleFolder={onToggleFolder}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
        isSelected
          ? 'bg-[#313244] text-[#cdd6f4]'
          : 'text-slate-400 hover:bg-[#262637] hover:text-slate-200'
      }`}
      style={{ paddingLeft }}
      onClick={() => onSelectNote(node)}
    >
      <div className="flex min-w-0 items-center gap-2">
        <FileText size={14} className="shrink-0 text-slate-500" />
        <span className="truncate">{node.name}</span>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDeleteNote(node);
        }}
        className="shrink-0 rounded p-1 text-slate-600 opacity-0 transition-all hover:bg-red-500/20 hover:text-red-400 group-hover:opacity-100"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
};

export default TreeItem;
