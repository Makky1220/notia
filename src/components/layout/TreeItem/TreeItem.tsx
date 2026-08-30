import { useEffect, useState } from 'react';
import { ChevronRight, Check, X, ChevronDown } from 'lucide-react';
import { type TreeNode } from '@/lib/types';

import { Button } from '../../ui/Button';

interface Props {
  node: TreeNode;
  depth: number;
  selectedNote: TreeNode | null;
  onSelectNote: (note: TreeNode) => void;
  onSelectImage?: (node: TreeNode) => void;
  onRenameNode: (node: TreeNode, newName: string) => void;
  onContextMenu?: (e: React.MouseEvent, node: TreeNode) => void;
  renameTarget?: string | null;
  onClearRenameTarget?: () => void;
  expandedFolders: Set<string>;
  onToggleFolder: (path: string) => void;
}

export const TreeItem = ({
  node,
  depth,
  selectedNote,
  onSelectNote,
  onSelectImage,
  onRenameNode,
  onContextMenu,
  renameTarget,
  onClearRenameTarget,
  expandedFolders,
  onToggleFolder,
}: Props) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(node.name);

  useEffect(() => {
    if (renameTarget === node.path) {
      setIsRenaming(true);
      setNewName(node.name);
      onClearRenameTarget?.();
    }
  }, [renameTarget, node.path, node.name, onClearRenameTarget]);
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
              ? 'bg-app-selection text-app-text-primary'
              : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
          }`}
          style={{ paddingLeft }}
          onContextMenu={(e) => {
            e.preventDefault();
            onContextMenu?.(e, node);
          }}
        >
          <span
            className="flex min-w-0 flex-1 items-center gap-1"
            onClick={() => onToggleFolder(node.path)}
          >
            {isExpanded ? (
              <ChevronDown size={14} className="shrink-0" />
            ) : (
              <ChevronRight size={14} className="shrink-0" />
            )}
            {isRenaming ? (
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onBlur={handleRenameSubmit}
                onKeyDown={handleRenameKeyDown}
                className="min-w-0 flex-1 bg-app-surface px-1 text-sm text-app-text-primary outline-none"
                autoFocus
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className="truncate">{node.name}</span>
            )}
          </span>
          {isRenaming && (
            <div className="flex shrink-0 gap-0.5">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleRenameSubmit();
                }}
                className="rounded p-1 text-app-success hover:bg-app-success/20"
              >
                <Check size={12} />
              </button>
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  setNewName(node.name);
                  setIsRenaming(false);
                }}
              >
                <X size={12} />
              </Button>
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
                onSelectImage={onSelectImage}
                onRenameNode={onRenameNode}
                onContextMenu={onContextMenu}
                renameTarget={renameTarget}
                onClearRenameTarget={onClearRenameTarget}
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
          ? 'bg-app-selection text-app-text-primary'
          : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
      }`}
      style={{ paddingLeft }}
      onClick={() => {
        if (node.type === 'image') onSelectImage?.(node);
        else onSelectNote(node);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(e, node);
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate">{node.name}</span>
      </div>
    </div>
  );
};
