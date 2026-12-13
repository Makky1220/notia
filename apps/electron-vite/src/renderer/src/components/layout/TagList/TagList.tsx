import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  GripVertical,
  Inbox,
  Plus,
  Search,
  Tag as TagIcon,
  X,
} from 'lucide-react';
import {
  TAG_COLOR_PRESETS,
  tagColorHex,
  type TagColor,
  type TagFilterMode,
  type TagSummary,
} from '#shared/tag-meta';
import { Button, ContextMenu } from '@notia/ui';

import {
  TAG_SORT_MODES,
  filterTags,
  reorderTagIds,
  sortTags,
  type TagSortMode,
} from '#renderer/lib/tag-view';

interface Props {
  tags: TagSummary[];
  selectedTagIds: string[];
  sortMode: TagSortMode;
  filterMode: TagFilterMode;
  untaggedCount: number;
  isUntaggedView: boolean;
  onToggleTag: (id: string) => void;
  onCreateTag: (name: string) => void;
  onRenameTag: (id: string, name: string) => void;
  onDeleteTag: (id: string) => void;
  onSetTagColor: (id: string, name: string, color: TagColor | null) => void;
  onReorderTags: (ordered: { id: string; name: string }[]) => void;
  onSortModeChange: (mode: TagSortMode) => void;
  onFilterModeChange: (mode: TagFilterMode) => void;
  onShowUntagged: () => void;
  onClearSelection?: () => void;
}

interface TagRowProps {
  tag: TagSummary;
  isSelected: boolean;
  isRenaming: boolean;
  isEditingColor: boolean;
  isDragOver: boolean;
  canReorder: boolean;
  onToggle: () => void;
  onRename: (name: string) => void;
  onCancelRename: () => void;
  onSetColor: (color: TagColor | null) => void;
  onCancelColor: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onDragStart: () => void;
  onDragOver: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
}

const TagRow = ({
  tag,
  isSelected,
  isRenaming,
  isEditingColor,
  isDragOver,
  canReorder,
  onToggle,
  onRename,
  onCancelRename,
  onSetColor,
  onCancelColor,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
}: TagRowProps) => {
  const [newName, setNewName] = useState(tag.name);

  // Entering rename mode always starts from the current name.
  useEffect(() => {
    if (isRenaming) setNewName(tag.name);
  }, [isRenaming, tag.name]);

  if (isRenaming) {
    const submit = () => {
      const trimmed = newName.trim();
      onCancelRename();
      if (trimmed === '' || trimmed === tag.name) return;
      onRename(trimmed);
    };
    return (
      <div className="flex items-center gap-1 rounded-md bg-app-hover px-2 py-1">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onBlur={submit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            } else if (e.key === 'Escape') {
              onCancelRename();
            }
          }}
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
            onClick={submit}
            aria-label="Save tag name"
            className="rounded p-1 text-app-success hover:bg-app-success/20"
          >
            <Check size={12} />
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onCancelRename}
            aria-label="Cancel tag rename"
          >
            <X size={12} />
          </Button>
        </div>
      </div>
    );
  }

  if (isEditingColor) {
    return (
      <div className="flex flex-col gap-1.5 rounded-md bg-app-hover px-2 py-1.5">
        <span className="text-[10px] text-app-text-muted">
          Color for {tag.name}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {TAG_COLOR_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              aria-label={`Set color ${preset.label}`}
              aria-pressed={tag.color === preset.key}
              onClick={() => {
                onSetColor(preset.key);
                onCancelColor();
              }}
              className={`h-4 w-4 rounded-full border border-black/20 ${
                tag.color === preset.key
                  ? 'ring-2 ring-app-accent ring-offset-1 ring-offset-app-hover'
                  : ''
              }`}
              style={{ backgroundColor: preset.hex }}
            />
          ))}
          <button
            type="button"
            onClick={() => {
              onSetColor(null);
              onCancelColor();
            }}
            aria-label="Clear tag color"
            className="rounded px-1 text-[10px] text-app-text-muted hover:text-app-text-primary"
          >
            None
          </button>
          <button
            type="button"
            onClick={onCancelColor}
            aria-label="Cancel color change"
            className="ml-auto rounded p-0.5 text-app-text-muted hover:text-app-text-primary"
          >
            <X size={12} />
          </button>
        </div>
      </div>
    );
  }

  const hex = tagColorHex(tag.color);

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={canReorder}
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
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', tag.id);
        onDragStart();
      }}
      onDragOver={(e) => {
        if (!canReorder) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver();
      }}
      onDrop={(e) => {
        if (!canReorder) return;
        e.preventDefault();
        onDrop();
      }}
      onDragEnd={onDragEnd}
      className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
        canReorder ? 'cursor-grab active:cursor-grabbing' : ''
      } ${
        isDragOver
          ? 'border-t-2 border-app-accent bg-app-hover'
          : isSelected
            ? 'bg-app-hover text-app-accent'
            : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
      }`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {canReorder && (
          <GripVertical
            size={10}
            className="shrink-0 text-app-text-muted opacity-60"
            aria-hidden
          />
        )}
        {hex === null ? (
          <TagIcon size={12} className="shrink-0" />
        ) : (
          <span
            aria-hidden
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: hex }}
          />
        )}
        <span className="truncate">{tag.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <span className="rounded-full bg-app-bg px-1.5 text-[10px] text-app-text-muted">
          {tag.noteCount}
        </span>
        {isSelected && <Check size={12} />}
      </span>
    </div>
  );
};

export const TagList = ({
  tags,
  selectedTagIds,
  sortMode,
  filterMode,
  untaggedCount,
  isUntaggedView,
  onToggleTag,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onSetTagColor,
  onReorderTags,
  onSortModeChange,
  onFilterModeChange,
  onShowUntagged,
  onClearSelection,
}: Props) => {
  const [newTagName, setNewTagName] = useState('');
  const [tagQuery, setTagQuery] = useState('');
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    tag: TagSummary;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [colorTarget, setColorTarget] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const visibleTags = useMemo(
    () => sortTags(filterTags(tags, tagQuery, selectedTagIds), sortMode),
    [tags, tagQuery, selectedTagIds, sortMode],
  );

  const handleCreate = () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    onCreateTag(trimmed);
    setNewTagName('');
  };

  const reorder = (dragged: string, target: string) => {
    const manualIds = sortTags(tags, 'manual').map((tag) => tag.id);
    const nextIds = reorderTagIds(manualIds, dragged, target);
    if (nextIds.join('\u0000') === manualIds.join('\u0000')) return;
    const byId = new Map(tags.map((tag) => [tag.id, tag]));
    onReorderTags(
      nextIds.map((id) => ({
        id,
        name: byId.get(id)?.name ?? id.slice('tag:'.length),
      })),
    );
  };

  const move = (id: string, delta: -1 | 1) => {
    const manualIds = sortTags(tags, 'manual').map((tag) => tag.id);
    const from = manualIds.indexOf(id);
    const to = from + delta;
    if (from === -1 || to < 0 || to >= manualIds.length) return;
    const target = manualIds[to];
    reorder(id, target);
  };

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 bg-app-sidebar">
        <div className="flex items-center gap-1 border-b border-app-border px-2 py-2">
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

        <div className="flex items-center gap-1 border-b border-app-border px-2 py-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              size={12}
              className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-app-text-muted"
            />
            <input
              type="text"
              value={tagQuery}
              onChange={(e) => setTagQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setTagQuery('');
              }}
              placeholder="Filter tags"
              aria-label="Filter tags"
              className="h-7 w-full rounded-md border border-app-border bg-app-surface pr-6 pl-7 text-xs text-app-text-primary placeholder:text-app-text-muted outline-none focus:border-app-accent"
            />
            {tagQuery && (
              <button
                type="button"
                onClick={() => setTagQuery('')}
                aria-label="Clear tag search"
                className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-0.5 text-app-text-muted hover:text-app-text-primary"
              >
                <X size={11} />
              </button>
            )}
          </div>
          <select
            value={sortMode}
            onChange={(e) => onSortModeChange(e.target.value as TagSortMode)}
            aria-label="Sort tags"
            className="h-7 w-[5.75rem] shrink-0 rounded-md border border-app-border bg-app-surface px-1 text-[11px] text-app-text-primary outline-none focus:border-app-accent"
          >
            {TAG_SORT_MODES.map((mode) => (
              <option key={mode.key} value={mode.key}>
                {mode.label}
              </option>
            ))}
          </select>
        </div>

        {selectedTagIds.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-b border-app-border px-2 py-1.5 text-[10px] text-app-text-muted">
            <span>{selectedTagIds.length} selected</span>
            <div
              role="group"
              aria-label="Tag filter mode"
              className="flex items-center overflow-hidden rounded border border-app-border"
            >
              <button
                type="button"
                aria-pressed={filterMode === 'any'}
                onClick={() => onFilterModeChange('any')}
                className={`px-1.5 py-0.5 ${
                  filterMode === 'any'
                    ? 'bg-app-accent text-white'
                    : 'hover:text-app-text-primary'
                }`}
              >
                Any
              </button>
              <button
                type="button"
                aria-pressed={filterMode === 'all'}
                onClick={() => onFilterModeChange('all')}
                className={`px-1.5 py-0.5 ${
                  filterMode === 'all'
                    ? 'bg-app-accent text-white'
                    : 'hover:text-app-text-primary'
                }`}
              >
                All
              </button>
            </div>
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
        <button
          type="button"
          aria-pressed={isUntaggedView}
          onClick={onShowUntagged}
          className={`mb-1 flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
            isUntaggedView
              ? 'bg-app-hover text-app-accent'
              : 'text-app-text-muted hover:bg-app-hover hover:text-app-text-secondary'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Inbox size={12} className="shrink-0" />
            <span className="truncate">Untagged</span>
          </span>
          <span className="shrink-0 rounded-full bg-app-bg px-1.5 text-[10px] text-app-text-muted">
            {untaggedCount}
          </span>
        </button>

        <div className="mb-1 border-t border-app-border" />

        {tags.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
            <TagIcon size={28} />
            <p className="text-xs">No tags yet</p>
            <p className="px-4 text-center text-[10px]">
              Tags classify notes across folders. Create your first tag above.
            </p>
          </div>
        ) : visibleTags.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-app-text-muted">
            <Search size={20} />
            <p className="text-xs">No matching tags</p>
          </div>
        ) : (
          visibleTags.map((tag) => (
            <TagRow
              key={tag.id}
              tag={tag}
              isSelected={selectedTagIds.includes(tag.id)}
              isRenaming={renameTarget === tag.id}
              isEditingColor={colorTarget === tag.id}
              isDragOver={dragOverId === tag.id && draggedId !== tag.id}
              canReorder={sortMode === 'manual'}
              onToggle={() => onToggleTag(tag.id)}
              onRename={(name) => onRenameTag(tag.id, name)}
              onCancelRename={() => setRenameTarget(null)}
              onSetColor={(color) => onSetTagColor(tag.id, tag.name, color)}
              onCancelColor={() => setColorTarget(null)}
              onContextMenu={(e) =>
                setContextMenu({
                  position: { x: e.clientX, y: e.clientY },
                  tag,
                })
              }
              onDragStart={() => setDraggedId(tag.id)}
              onDragOver={() => setDragOverId(tag.id)}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDrop={() => {
                if (draggedId !== null) reorder(draggedId, tag.id);
                setDraggedId(null);
                setDragOverId(null);
              }}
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
              label: 'Change color…',
              onClick: () => setColorTarget(contextMenu.tag.id),
            },
            {
              label: 'Move up',
              disabled: sortTags(tags, 'manual')[0]?.id === contextMenu.tag.id,
              onClick: () => move(contextMenu.tag.id, -1),
            },
            {
              label: 'Move down',
              disabled:
                sortTags(tags, 'manual').at(-1)?.id === contextMenu.tag.id,
              onClick: () => move(contextMenu.tag.id, 1),
            },
            { label: '', onClick: () => {}, separator: true },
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
