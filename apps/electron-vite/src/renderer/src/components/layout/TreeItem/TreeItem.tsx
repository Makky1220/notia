import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Check, X, ChevronDown } from 'lucide-react';
import { type NoteMeta, type TreeItem as TreeItemType } from '#preload/index.d';

import { displayNoteTitle } from '../../../lib/note-title';
import {
  getNoteDragId,
  hasNoteDragData,
  noteDragText,
  setNoteDragData,
} from '../../../lib/note-drag';
import { Button } from '@notia/ui';

interface Props {
  node: TreeItemType;
  depth: number;
  selectedNote: NoteMeta | null;
  onSelectNote: (note: TreeItemType) => void;
  onRenameNode: (node: TreeItemType, newName: string) => void;
  onMoveNote?: (noteId: string, folderId: string | null) => void;
  onContextMenu?: (e: React.MouseEvent, node: TreeItemType) => void;
  renameTarget?: string | null;
  onClearRenameTarget?: () => void;
  expandedFolders: Set<string>;
  onToggleFolder: (id: string) => void;
  /** ノートノード id から絶対パスへのマップ。再帰子ノードへも伝播する。 */
  notePathMap?: Map<string, string>;
}

export const TreeItem = ({
  node,
  depth,
  selectedNote,
  onSelectNote,
  onRenameNode,
  onMoveNote,
  onContextMenu,
  renameTarget,
  onClearRenameTarget,
  expandedFolders,
  onToggleFolder,
  notePathMap,
}: Props) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(node.name);
  const [isDropTarget, setIsDropTarget] = useState(false);
  // 子要素（ラベル・アイコン等）をまたぐ dragenter/dragleave の連続発火を
  // 数えて、フォルダ行から実際に外れたときだけハイライトを消す。
  const dropDepthRef = useRef(0);
  // ドラッグ中かどうかは state にしない。state を変えると行が再レンダリングされ、
  // その再描画がドラッグゴーストのちらつきを招く。
  const draggingRef = useRef(false);
  // ドラッグ直後に click が発火しても選択しないためのフラグ。
  // 次の通常クリックの mousedown で解除される。
  const suppressClickRef = useRef(false);

  // ウィンドウ外の他アプリへドロップすると dragend が届かないことがある。
  // ref だけを倒すので再レンダリングは起きない。
  useEffect(() => {
    const reset = (): void => {
      draggingRef.current = false;
      dropDepthRef.current = 0;
      setIsDropTarget(false);
    };
    document.addEventListener('dragend', reset, true);
    document.addEventListener('drop', reset, true);
    window.addEventListener('blur', reset);
    return () => {
      document.removeEventListener('dragend', reset, true);
      document.removeEventListener('drop', reset, true);
      window.removeEventListener('blur', reset);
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
    const handleFolderDragEnter = (
      e: React.DragEvent<HTMLDivElement>,
    ): void => {
      if (!hasNoteDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      dropDepthRef.current += 1;
      setIsDropTarget(true);
    };

    const handleFolderDragOver = (e: React.DragEvent<HTMLDivElement>): void => {
      if (!hasNoteDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
    };

    const handleFolderDragLeave = (
      e: React.DragEvent<HTMLDivElement>,
    ): void => {
      if (!hasNoteDragData(e.dataTransfer)) return;
      e.stopPropagation();
      dropDepthRef.current = Math.max(0, dropDepthRef.current - 1);
      if (dropDepthRef.current === 0) setIsDropTarget(false);
    };

    const handleFolderDrop = (e: React.DragEvent<HTMLDivElement>): void => {
      if (!hasNoteDragData(e.dataTransfer)) return;
      e.preventDefault();
      e.stopPropagation();
      dropDepthRef.current = 0;
      setIsDropTarget(false);
      const noteId = getNoteDragId(e.dataTransfer);
      if (noteId) onMoveNote?.(noteId, node.id);
    };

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
          className={`flex cursor-pointer items-center justify-between rounded-md py-1.5 pr-1 text-sm transition-colors ${
            isDropTarget
              ? 'bg-app-selection text-app-text-primary ring-1 ring-app-accent ring-inset'
              : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
          }`}
          onClick={() => onToggleFolder(node.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleFolder(node.id);
            }
          }}
          onDragEnter={handleFolderDragEnter}
          onDragOver={handleFolderDragOver}
          onDragLeave={handleFolderDragLeave}
          onDrop={handleFolderDrop}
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
                onMoveNote={onMoveNote}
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

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>): void => {
    draggingRef.current = true;
    suppressClickRef.current = true;

    // ノートの絶対パス（vault 内の実ファイル）を渡す。取得できていない場合のみ
    // 表示タイトルへフォールバックする。
    setNoteDragData(
      e.dataTransfer,
      noteDragText(notePathMap?.get(node.id), displayNoteTitle(node.title)),
      node.id,
    );
    // 独自のゴーストは作らない。すでに描画済みの行を Chromium 標準の
    // ドラッグ画像としてそのまま使うことで、dragstart 時の余計な
    // レイアウト・描画・スナップショット生成を避けて開始を速くする。
  };

  return (
    <div
      className={`group flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
        isSelected
          ? 'bg-app-selection text-app-text-primary'
          : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
      } cursor-grab active:cursor-grabbing`}
      style={{ paddingLeft }}
      draggable="true"
      onMouseDown={() => {
        suppressClickRef.current = false;
      }}
      onDragStart={handleDragStart}
      onDragEnd={() => {
        draggingRef.current = false;
      }}
      onClick={() => {
        // ドラッグ中・ドラッグ直後のクリックでは選択を発火させない。
        if (draggingRef.current || suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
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
