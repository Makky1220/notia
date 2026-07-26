import { useState } from 'react';
import {
  ChevronRight,
  Folder,
  FolderOpen,
  FileText,
  Trash2,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { type TreeNode } from '../../../preload/index.d';

interface Props {
  node: TreeNode;
  depth: number;
  selectedNote: TreeNode | null;
  onSelectNote: (note: TreeNode) => void;
  onDeleteNode: (node: TreeNode) => void;
  onRenameNode: (node: TreeNode, newName: string) => void;
  expandedFolders: Set<string>;
  onToggleFolder: (path: string) => void;
}

const TreeItem = ({
  node,
  depth,
  selectedNote,
  onSelectNote,
  onDeleteNode,
  onRenameNode,
  expandedFolders,
  onToggleFolder,
}: Props) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(node.name);
  const isExpanded = expandedFolders.has(node.path);
  const isSelected = selectedNote?.path === node.path;
  const paddingLeft = `${depth * 12 + 8}px`;

  const handleRenameSubmit = () => {
    if (newName.trim() && newName !== node.name) {
      onRenameNode(node, newName.trim());
    }
    setIsRenaming(false);
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleRenameSubmit();
    } else if (e.key === 'Escape') {
      setNewName(node.name);
      setIsRenaming(false);
    }
  };

  if (node.type === 'folder') {
    return (
      <div>
        <div
          className={`group flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-sm transition-colors ${
            isSelected
              ? 'bg-[#313244] text-[#cdd6f4]'
              : 'text-slate-400 hover:bg-[#262637] hover:text-slate-200'
          }`}
          style={{ paddingLeft }}
        >
          <span
            className="flex min-w-0 flex-1 items-center gap-1"
            onClick={() => onToggleFolder(node.path)}
          >
            {isExpanded ? (
              <ChevronRight size={14} className="shrink-0" />
            ) : (
              <ChevronRight size={14} className="shrink-0 rotate-90" />
            )}
            {isExpanded ? (
              <FolderOpen size={14} className="shrink-0 text-cyan-400" />
            ) : (
              <Folder size={14} className="shrink-0 text-cyan-400" />
            )}
            {isRenaming ? (
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onBlur={handleRenameSubmit}
                onKeyDown={handleRenameKeyDown}
                className="min-w-0 flex-1 bg-[#1e1e2e] px-1 text-sm text-[#cdd6f4] outline-none"
                autoFocus
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className="truncate">{node.name}</span>
            )}
          </span>
          {!isRenaming && (
            <div className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsRenaming(true);
                }}
                className="rounded p-1 text-slate-500 hover:bg-[#3a3a4a] hover:text-slate-300"
                title="Rename"
              >
                <Pencil size={12} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNode(node);
                }}
                className="rounded p-1 text-slate-500 hover:bg-red-500/20 hover:text-red-400"
                title="Delete"
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}
          {isRenaming && (
            <div className="flex shrink-0 gap-0.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleRenameSubmit();
                }}
                className="rounded p-1 text-green-400 hover:bg-green-500/20"
              >
                <Check size={12} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setNewName(node.name);
                  setIsRenaming(false);
                }}
                className="rounded p-1 text-slate-500 hover:bg-[#3a3a4a] hover:text-slate-300"
              >
                <X size={12} />
              </button>
            </div>
          )}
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
                onDeleteNode={onDeleteNode}
                onRenameNode={onRenameNode}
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
          onDeleteNode(node);
        }}
        className="shrink-0 rounded p-1 text-slate-600 opacity-0 transition-all hover:bg-red-500/20 hover:text-red-400 group-hover:opacity-100"
      >
        <Trash2 size={13} />
      </button>
    </div>
  );
};

export default TreeItem;
