import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Check, X, ChevronDown } from 'lucide-react';
import { type NoteMeta, type TreeItem as TreeItemType } from '#preload/index.d';

import { displayNoteTitle } from '../../../lib/note-title';
import {
  createNoteDragImage,
  dragHotspot,
  endNoteDragGhost,
  hideDragSource,
  hideNativeDragImage,
  noteDragText,
  setNoteDragData,
  solidBackground,
  startNoteDragGhost,
} from '../../../lib/note-drag';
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
  /** ノートノード id から絶対パスへのマップ。再帰子ノードへも伝播する。 */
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
  notePathMap,
}: Props) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(node.name);
  // ドラッグ中かどうかは state にしない。state を変えると行が再レンダリングされ、
  // その再描画がドラッグゴーストのちらつき（特にウィンドウをまたぐとき）を招く。
  const draggingRef = useRef(false);

  // ウィンドウ外の他アプリへドロップすると dragend が届かないことがある。
  // ref だけを倒すので再レンダリングは起きず、クリック誤発火だけを確実に防ぐ。
  useEffect(() => {
    const reset = (): void => {
      draggingRef.current = false;
      // ゴーストが起動していない場合でも、透明にした行を必ず戻す。
      endNoteDragGhost();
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

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>): void => {
    draggingRef.current = true;

    // ノートの絶対パス（vault 内の実ファイル）を渡す。取得できていない場合のみ
    // 表示タイトルへフォールバックする。
    const text = noteDragText(
      notePathMap?.get(node.id),
      displayNoteTitle(node.title),
    );
    setNoteDragData(e.dataTransfer, text);
    // OS 標準のドラッグ画像は macOS でカーソルに追従しきれないことがある。
    // ネイティブ画像は隠し、メインプロセスが動かす専用ゴーストを表示する。
    hideNativeDragImage(e.dataTransfer);

    const source = e.currentTarget;
    const rect = source.getBoundingClientRect();
    const computed = window.getComputedStyle(source);
    const sidebar = source.closest('aside');
    const sidebarBackground = sidebar
      ? window.getComputedStyle(sidebar).backgroundColor
      : '';
    const rowBackground = solidBackground(computed.backgroundColor, '');
    const background = solidBackground(
      rowBackground,
      solidBackground(sidebarBackground, '#2b2b2b'),
    );
    const iconDataUrl = createNoteDragImage(
      displayNoteTitle(node.title),
      rect.width,
      rect.height,
      {
        background,
        color: computed.color || '#f5f5f5',
        font: `${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`,
      },
    );
    // ネイティブ画像が消えない環境でも二重に見えないよう、元の行を透明にする。
    hideDragSource(source);

    if (iconDataUrl) {
      const hotspot = dragHotspot(e.clientX, e.clientY, rect);
      startNoteDragGhost({
        iconDataUrl,
        width: rect.width,
        height: rect.height,
        offsetX: hotspot.x,
        offsetY: hotspot.y,
      });
    }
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
      onDragStart={handleDragStart}
      onDragEnd={() => {
        draggingRef.current = false;
        endNoteDragGhost();
      }}
      onClick={() => {
        // ドラッグ中は選択を発火させない（ドラッグとクリックの誤検出を防ぐ）。
        if (draggingRef.current) return;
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
