import { useEffect, useState } from 'react';
import { ChevronRight, Check, X, ChevronDown } from 'lucide-react';
import { type NoteMeta, type TreeItem as TreeItemType } from '#preload/index.d';

import { displayNoteTitle } from '../../../lib/note-title';
import { Button } from '@notia/ui';

interface Props {
  node: TreeItemType;
  depth: number;
  selectedNote: NoteMeta | null;
  onSelectNote: (note: TreeItemType) => void;
  onRenameNode: (node: TreeItemType, newName: string) => void;
  onContextMenu?: (e: React.MouseEvent, node: TreeItemType) => void;
  renameTarget?: string | null;
  onClearRenameTarget?: () => void;
  expandedFolders: Set<string>;
  onToggleFolder: (id: string) => void;
  /** ノートノードの場合、vault 内の相対パス（例: `folder/note.md`）。 */
  notePath?: string;
  /** ノートノード id から vault 内相対パスへのマップ。再帰子ノードへも伝播する。 */
  notePathMap?: Map<string, string>;
}

export const TreeItem = ({
  node,
  depth,
  selectedNote,
  onSelectNote,
  onRenameNode,
  onContextMenu,
  renameTarget,
  onClearRenameTarget,
  expandedFolders,
  onToggleFolder,
  notePath,
  notePathMap,
}: Props) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(node.name);
  const [isDragging, setIsDragging] = useState(false);

  // ウィンドウの外にドラッグして他アプリへドロップした場合でも、
  // React の onDragEnd が発火しないことがあるため、window レベルで
  // dragend / mouseup / blur を捕捉して isDragging を確実にリセットする。
  // また dragover で preventDefault しないと、ウィンドウ外へのドラッグ中に
  // ブラウザのデフォルト挙動（ページ遷移など）が割り込んで不安定になる。
  useEffect(() => {
    const handleDragEnd = () => setIsDragging(false);
    const handleDragOver = (e: DragEvent) => e.preventDefault();
    const handleMouseUp = () => setIsDragging(false);
    const handleBlur = () => setIsDragging(false);
    window.addEventListener('dragend', handleDragEnd);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('dragend', handleDragEnd);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    if (renameTarget === node.id) {
      setIsRenaming(true);
      setNewName(node.name);
      onClearRenameTarget?.();
    }
  }, [renameTarget, node.id, node.name, onClearRenameTarget]);
  const isExpanded = expandedFolders.has(node.id);
  const isSelected = selectedNote?.id === node.id;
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
      setIsRenaming(false);
      setNewName(node.name);
    }
  };

  if (node.type === 'folder') {
    return (
      <div
        className="group select-none"
        style={{ paddingLeft }}
        onContextMenu={(e) => {
          e.preventDefault();
          onContextMenu?.(e, node);
        }}
      >
        <div
          className="flex cursor-pointer items-center justify-between rounded-md py-1.5 pr-1 text-sm text-app-text-muted transition-colors hover:bg-app-hover hover:text-app-text-secondary"
          onClick={() => onToggleFolder(node.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleFolder(node.id);
            }
          }}
        >
          <span className="flex min-w-0 items-center gap-1">
            <span className="shrink-0">
              {isExpanded ? (
                <ChevronDown size={14} className="shrink-0" />
              ) : (
                <ChevronRight size={14} className="shrink-0" />
              )}
            </span>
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
                key={child.id}
                node={child}
                depth={depth + 1}
                selectedNote={selectedNote}
                onSelectNote={onSelectNote}
                onRenameNode={onRenameNode}
                onContextMenu={onContextMenu}
                renameTarget={renameTarget}
                onClearRenameTarget={onClearRenameTarget}
                expandedFolders={expandedFolders}
                onToggleFolder={onToggleFolder}
                notePathMap={notePathMap}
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
      } cursor-grab ${isDragging ? 'cursor-grabbing' : ''}`}
      style={{ paddingLeft }}
      draggable="true"
      onDragStart={(e) => {
        setIsDragging(true);
        // ドラッグゴーストをマウス位置に追従させる。ブラウザ標準の
        // スナップショットだけだとマウス位置とズレて不安定になるため、
        // 元要素をゴースト画像として明示的に設定し、オフセットを
        // マウス位置に合わせる。
        const rect = e.currentTarget.getBoundingClientRect();
        e.dataTransfer.setDragImage(
          e.currentTarget,
          e.clientX - rect.left,
          e.clientY - rect.top,
        );
        // サイドバーのノート項目をターミナルや他アプリへドラッグした際に
        // ノートの vault 内相対パスをテキストとして転送する（パスが不明な場合はタイトル）。
        e.dataTransfer.setData(
          'text/plain',
          notePathMap?.get(node.id) ?? notePath ?? node.title,
        );
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onDragEnd={() => {
        setIsDragging(false);
      }}
      onClick={() => {
        // ドラッグ中は選択を発火させない（ドラッグとクリックの誤検出を防ぐ）。
        if (isDragging) return;
        onSelectNote(node);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(e, node);
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate">{displayNoteTitle(node.name)}</span>
      </div>
    </div>
  );
};
