import { useEffect, useState } from 'react';
import { Check, Plus, Tag as TagIcon, X } from 'lucide-react';
import { type Tag } from '#preload/index.d';

import { Button } from '../../ui/Button';
import { ContextMenu } from '../../ui/ContextMenu';

interface Props {
  tags: Tag[];
  selectedTagIds: string[];
  onToggleTag: (id: string) => void;
  onCreateTag: (name: string) => void;
  onRenameTag: (id: string, name: string) => void;
  onDeleteTag: (id: string) => void;
  onClearSelection?: () => void;
}

interface TagRowProps {
  tag: Tag;
  isSelected: boolean;
  renameTarget: string | null;
  onClearRenameTarget: () => void;
  onToggle: () => void;
  onRename: (name: string) => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

const TagRow = ({
  tag,
  isSelected,
  renameTarget,
  onClearRenameTarget,
  onToggle,
  onRename,
  onContextMenu,
}: TagRowProps) => {
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(tag.name);

  useEffect(() => {
    if (renameTarget === tag.id) {
      setIsRenaming(true);
      setNewName(tag.name);
      onClearRenameTarget();
    }
  }, [renameTarget, tag.id, tag.name, onClearRenameTarget]);

  const handleRenameSubmit = () => {
    if (newName.trim() && newName.trim() !== tag.name) {
      onRename(newName.trim());
    }
    setIsRenaming(false);
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleRenameSubmit();
    } else if (e.key === 'Escape') {
      setIsRenaming(false);
      setNewName(tag.name);
    }
  };

  if (isRenaming) {
    return (
      <div className="flex items-center gap-1 rounded-md bg-app-hover px-2 py-1">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onBlur={handleRenameSubmit}
          onKeyDown={handleRenameKeyDown}
          aria-label={`Rename tag ${tag.name}`}
          className="min-w-0 flex-1 rounded bg-app-surface px-1 text-sm text-app-text-primary outline-none"
          autoFocus
        />
        {/* blur を止めてから click で確定させる（focus 依存の二重送信を避ける） */}
        <div
          className="flex shrink-0 gap-0.5"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onClick={handleRenameSubmit}
            aria-label="Save tag name"
            className="rounded p-1 text-app-success hover:bg-app-success/20"
          >
            <Check size={12} />
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setNewName(tag.name);
              setIsRenaming(false);
            }}
            aria-label="Cancel tag rename"
          >
            <X size={12} />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e);
      }}
      className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
        isSelected
          ? 'bg-app-hover text-app-accent'
          : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <TagIcon size={12} className="shrink-0" />
        <span className="truncate">{tag.name}</span>
      </span>
      {isSelected && <Check size={12} className="shrink-0" />}
    </div>
  );
};

export const TagList = ({
  tags,
  selectedTagIds,
  onToggleTag,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onClearSelection,
}: Props) => {
  const [newTagName, setNewTagName] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    tag: Tag;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);

  const handleCreate = () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    onCreateTag(trimmed);
    setNewTagName('');
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 bg-app-sidebar">
        <div className="flex items-center gap-1 border-b border-app-border-strong px-2 py-2">
          <input
            type="text"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCreate();
              }
            }}
            placeholder="New tag"
            aria-label="New tag name"
            className="h-7 min-w-0 flex-1 rounded-md border border-app-border bg-app-surface px-2 text-xs text-app-text-primary placeholder:text-app-text-muted outline-none focus:border-app-accent"
          />
          <Button
            variant="primary"
            size="md"
            onClick={handleCreate}
            title="Create tag"
            aria-label="Create tag"
          >
            <Plus size={14} />
          </Button>
        </div>

        {selectedTagIds.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-b border-app-border px-2 py-1.5 text-[10px] text-app-text-muted">
            <span>{selectedTagIds.length} selected</span>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                aria-label="Clear tag selection"
                className="rounded px-1 text-app-text-muted hover:text-app-text-primary"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      <div className="px-2 py-1">
        {tags.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
            <TagIcon size={28} />
            <p className="text-xs">No tags yet</p>
            <p className="px-4 text-center text-[10px]">
              Tags classify notes across folders. Create your first tag above.
            </p>
          </div>
        ) : (
          tags.map((tag) => (
            <TagRow
              key={tag.id}
              tag={tag}
              isSelected={selectedTagIds.includes(tag.id)}
              renameTarget={renameTarget}
              onClearRenameTarget={() => setRenameTarget(null)}
              onToggle={() => onToggleTag(tag.id)}
              onRename={(name) => onRenameTag(tag.id, name)}
              onContextMenu={(e) =>
                setContextMenu({
                  position: { x: e.clientX, y: e.clientY },
                  tag,
                })
              }
            />
          ))
        )}
      </div>

      {contextMenu && (
        <ContextMenu
          position={contextMenu.position}
          items={[
            {
              label: 'Rename',
              onClick: () => setRenameTarget(contextMenu.tag.id),
            },
            {
              label: 'Delete',
              onClick: () => onDeleteTag(contextMenu.tag.id),
              danger: true,
            },
          ]}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
