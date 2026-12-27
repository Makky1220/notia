import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import {
  Folder,
  Calendar,
  Search,
  Settings,
  SquarePen,
  FolderPlus,
  Tag as TagIcon,
  Trash2,
  GitBranch,
  X,
  FolderOpen,
  FileText,
  FileInput,
  FileOutput,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  type DailyNoteEntry,
  type NoteMeta,
  type SearchResult,
  type TrashedNote,
  type TreeItem,
} from '#preload/index.d';
import type { TagColor, TagFilterMode, TagSummary } from '#shared/tag-meta';
import type { TagSortMode, TagViewNote } from '../../../lib/tag-view';
import { displayNoteTitle } from '../../../lib/note-title';
import { buildNotePathMap } from '../../../lib/note-drag';
import { TreeItem as TreeItemView } from '../TreeItem';
import { TagList } from '../TagList';
import { TrashList } from '../TrashList';
import { ContextMenu, Button } from '@notia/ui';
import { DailyCalendar } from '../../calendar/DailyCalendar';

/** タグフィルタ結果（`NoteMeta`）を `onSelectNote` の受け口である `TreeItem` に変換する。 */
function noteMetaToTreeItem(note: NoteMeta): TreeItem {
  return {
    type: 'note',
    id: note.id,
    name: note.title,
    title: note.title,
    folderId: note.folderId,
    updatedAt: note.updatedAt,
  };
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Current sidebar width in px (session-only). */
  width: number;
  onWidthChange: (width: number) => void;
  /** Reset width to the default (double-click on the resize handle). */
  onWidthReset: () => void;
  sidebarTab: 'file' | 'calendar' | 'trash' | 'git';
  onSidebarTabChange: (tab: 'file' | 'calendar' | 'trash' | 'git') => void;
  tree: TreeItem[];
  selectedNote: NoteMeta | null;
  onSelectNote: (note: TreeItem) => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
  onCreateDailyNote: () => void;
  onDeleteNode: (node: TreeItem) => void;
  onRenameNode: (node: TreeItem, newName: string) => void;
  onMoveNote: (noteId: string, folderId: string | null) => void;
  onOpenSettings: () => void;
  onImportMarkdown: () => void;
  onExportMarkdown: () => void;
  /** Whether git is available for the current vault. Controls git tab visibility. */
  gitEnabled?: boolean;
  statusMessage: string | null;
  expandedFolders: Set<string>;
  onToggleFolder: (id: string) => void;
  dailyNotes: DailyNoteEntry[];
  onCalendarSelectNote: (noteId: string) => void;
  onCalendarCreateDailyNote: (dateStr: string) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  searchResults: SearchResult[];
  searchInputRef: RefObject<HTMLInputElement | null>;
  tags: TagSummary[];
  selectedTagIds: string[];
  tagSortMode: TagSortMode;
  onTagSortModeChange: (mode: TagSortMode) => void;
  tagFilterMode: TagFilterMode;
  onTagFilterModeChange: (mode: TagFilterMode) => void;
  onToggleTag: (id: string) => void;
  onRenameTag: (id: string, name: string) => void;
  onDeleteTag: (id: string) => void;
  onSetTagColor: (id: string, name: string, color: TagColor | null) => void;
  onReorderTags: (ordered: { id: string; name: string }[]) => void;
  onClearSelection: () => void;
  /** ノート一覧下部のタグセクションを折り畳んでいるかどうか。 */
  isTagsCollapsed: boolean;
  onToggleTagsCollapsed: () => void;
  tagFilteredNotes: TagViewNote[];
  isTagFiltering: boolean;
  trashedNotes: TrashedNote[];
  onRestoreTrash: (id: string) => void;
  onPurgeTrash: (id: string) => void;
  onPurgeAllTrash: () => void;
}

export const NoteSidebar = ({
  isOpen,
  onClose,
  width,
  onWidthChange,
  onWidthReset,
  sidebarTab,
  onSidebarTabChange,
  tree,
  selectedNote,
  onSelectNote,
  onCreateNote,
  onCreateFolder,
  onCreateDailyNote,
  onDeleteNode,
  onRenameNode,
  onMoveNote,
  onOpenSettings,
  onImportMarkdown,
  onExportMarkdown,
  gitEnabled = false,
  statusMessage,
  expandedFolders,
  onToggleFolder,
  dailyNotes,
  onCalendarSelectNote,
  onCalendarCreateDailyNote,
  searchQuery,
  onSearchQueryChange,
  searchResults,
  searchInputRef,
  tags,
  selectedTagIds,
  tagSortMode,
  onTagSortModeChange,
  tagFilterMode,
  onTagFilterModeChange,
  onToggleTag,
  onRenameTag,
  onDeleteTag,
  onSetTagColor,
  onReorderTags,
  onClearSelection,
  isTagsCollapsed,
  onToggleTagsCollapsed,
  tagFilteredNotes,
  isTagFiltering,
  trashedNotes,
  onRestoreTrash,
  onPurgeTrash,
  onPurgeAllTrash,
}: Props) => {
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    node: TreeItem;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  // ドラッグ開始時に同期的に絶対パスを渡す必要があるため、ノート id →
  // 絶対パスをツリー更新に合わせて事前取得しておく。
  const [notePathMap, setNotePathMap] = useState<Map<string, string>>(
    () => new Map(),
  );
  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      const api = window.api;
      if (!api?.getNotePaths) return;
      try {
        const entries = await api.getNotePaths();
        if (!cancelled) setNotePathMap(buildNotePathMap(entries));
      } catch {
        // 取得できなくてもドラッグはタイトルへフォールバックする。
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [tree]);
  const isSearching = searchQuery.trim().length > 0;
  const tagsPanelId = useId();

  const resizeStartRef = useRef<{ x: number; width: number } | null>(null);

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    resizeStartRef.current = { x: e.clientX, width };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = resizeStartRef.current;
    if (!start) return;
    onWidthChange(start.width + (e.clientX - start.x));
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    resizeStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, node: TreeItem) => {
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
        style={{ '--sidebar-width': `${width}px` } as React.CSSProperties}
        className={`fixed inset-y-0 left-0 z-50 flex transform flex-col bg-app-sidebar text-app-text-primary transition-all duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:inset-y-0 md:mt-0 md:translate-x-0 md:transform-none ${
          isOpen
            ? 'md:w-[var(--sidebar-width)] md:border-r md:border-app-border'
            : 'md:w-0 md:overflow-hidden'
        }`}
      >
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-9 min-w-[var(--sidebar-width)] shrink-0 cursor-default items-center px-4"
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
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onSidebarTabChange('trash')}
              className={`rounded-none ${
                sidebarTab === 'trash'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : ''
              }`}
            >
              <Trash2 size={14} />
            </Button>
            {gitEnabled && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onSidebarTabChange('git')}
                className={`rounded-none ${
                  sidebarTab === 'git'
                    ? 'text-app-accent border-b-2 border-app-accent'
                    : ''
                }`}
                title="Git"
                aria-label="Git"
              >
                <GitBranch size={14} />
              </Button>
            )}
          </div>
        </div>

        {sidebarTab === 'file' && (
          <>
            <div className="flex min-w-[var(--sidebar-width)] items-center gap-1 border-b border-app-border px-2 py-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={13}
                  className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-app-text-muted"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') onSearchQueryChange('');
                  }}
                  placeholder="Search"
                  aria-label="Search notes"
                  className="h-7 w-full rounded-md border border-app-border bg-app-surface pr-6 pl-7 text-xs text-app-text-primary placeholder:text-app-text-muted outline-none focus:border-app-accent"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchQueryChange('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-0.5 text-app-text-muted hover:text-app-text-primary"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <Button
                variant="primary"
                size="md"
                onClick={onCreateNote}
                title="New note"
              >
                <SquarePen size={14} />
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={onCreateFolder}
                title="New folder"
              >
                <FolderPlus size={14} />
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

            <div className="min-h-0 min-w-[var(--sidebar-width)] flex-1 overflow-y-auto px-2 py-1">
              {isTagFiltering ? (
                <>
                  <div className="sticky top-0 z-10 mb-1 flex items-center justify-between gap-2 rounded-md bg-app-sidebar px-2 py-1.5 text-[10px] text-app-text-muted">
                    <span className="truncate">
                      {`${tagFilteredNotes.length} tagged notes${
                        tagFilterMode === 'all' ? ' · All' : ''
                      }`}
                    </span>
                    <button
                      type="button"
                      onClick={onClearSelection}
                      aria-label="Clear tag filter"
                      className="shrink-0 rounded px-1 text-app-text-muted hover:text-app-text-primary"
                    >
                      Clear
                    </button>
                  </div>

                  {tagFilteredNotes.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onSelectNote(noteMetaToTreeItem(note))}
                      className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-app-surface-hover hover:text-app-text-secondary"
                    >
                      <span className="flex w-full min-w-0 items-center gap-2">
                        <FileText size={12} className="shrink-0" />
                        <span className="truncate">
                          {displayNoteTitle(note.title)}
                        </span>
                      </span>
                      {note.snippet && (
                        <span className="w-full truncate pl-5 text-[10px] text-app-text-muted">
                          {note.snippet}
                        </span>
                      )}
                    </button>
                  ))}

                  {tagFilteredNotes.length === 0 && (
                    <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
                      <TagIcon size={28} />
                      <p className="text-xs">
                        {isSearching
                          ? 'No matching notes'
                          : 'No notes with these tags'}
                      </p>
                    </div>
                  )}
                </>
              ) : isSearching ? (
                <>
                  {searchResults.map((result) => (
                    <button
                      key={result.id}
                      type="button"
                      onClick={() =>
                        onSelectNote({
                          type: 'note',
                          id: result.id,
                          name: result.title,
                          title: result.title,
                          folderId: result.folderId,
                          updatedAt: 0,
                        })
                      }
                      className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-app-surface-hover hover:text-app-text-secondary"
                    >
                      <span className="w-full truncate">
                        {displayNoteTitle(result.title)}
                      </span>
                      <span className="w-full truncate text-[10px] text-app-text-muted">
                        {result.snippet}
                      </span>
                    </button>
                  ))}

                  {searchResults.length === 0 && (
                    <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
                      <p className="text-xs">No matching notes</p>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {tree.map((node) => (
                    <TreeItemView
                      key={node.id}
                      node={node}
                      depth={0}
                      selectedNote={selectedNote}
                      onSelectNote={onSelectNote}
                      onRenameNode={onRenameNode}
                      onMoveNote={onMoveNote}
                      expandedFolders={expandedFolders}
                      onToggleFolder={onToggleFolder}
                      onContextMenu={handleContextMenu}
                      renameTarget={renameTarget}
                      onClearRenameTarget={() => setRenameTarget(null)}
                      notePathMap={notePathMap}
                    />
                  ))}

                  {tree.length === 0 && (
                    <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
                      <FolderOpen size={28} />
                      <p className="text-xs">No notes found</p>
                      <p className="px-4 text-center text-[10px]">
                        Notes are stored locally in SQLite. Create your first
                        note above.
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="min-w-[var(--sidebar-width)] shrink-0 border-t border-app-border">
              <button
                type="button"
                onClick={onToggleTagsCollapsed}
                aria-expanded={!isTagsCollapsed}
                aria-controls={tagsPanelId}
                className="flex w-full items-center gap-1.5 px-3 py-1.5 text-xs text-app-text-secondary hover:bg-app-hover hover:text-app-text-primary"
              >
                {isTagsCollapsed ? (
                  <ChevronRight size={12} className="shrink-0" />
                ) : (
                  <ChevronDown size={12} className="shrink-0" />
                )}
                <TagIcon size={12} className="shrink-0" />
                <span className="flex-1 text-left">Tags</span>
                <span className="shrink-0 rounded-full bg-app-bg px-1.5 text-[10px] text-app-text-muted">
                  {tags.length}
                </span>
              </button>
              {!isTagsCollapsed && (
                <div
                  id={tagsPanelId}
                  className="max-h-[45vh] overflow-y-auto border-t border-app-border"
                >
                  <TagList
                    tags={tags}
                    selectedTagIds={selectedTagIds}
                    sortMode={tagSortMode}
                    filterMode={tagFilterMode}
                    onToggleTag={onToggleTag}
                    onRenameTag={onRenameTag}
                    onDeleteTag={onDeleteTag}
                    onSetTagColor={onSetTagColor}
                    onReorderTags={onReorderTags}
                    onSortModeChange={onTagSortModeChange}
                    onFilterModeChange={onTagFilterModeChange}
                    onClearSelection={onClearSelection}
                  />
                </div>
              )}
            </div>
          </>
        )}

        {sidebarTab === 'calendar' && (
          <div className="min-w-[var(--sidebar-width)] flex-1 overflow-y-auto">
            <DailyCalendar
              dailyNotes={dailyNotes}
              onSelectNote={onCalendarSelectNote}
              onCreateDailyNote={onCalendarCreateDailyNote}
            />
          </div>
        )}

        {sidebarTab === 'trash' && (
          <div className="min-w-[var(--sidebar-width)] flex-1 overflow-y-auto">
            <TrashList
              notes={trashedNotes}
              onRestore={onRestoreTrash}
              onPurge={onPurgeTrash}
              onPurgeAll={onPurgeAllTrash}
            />
          </div>
        )}

        <div className="min-w-[var(--sidebar-width)] shrink-0 border-t border-app-border px-2 py-2">
          <div className="flex items-center gap-1">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-[10px] text-app-text-muted">
              <FileText size={12} className="shrink-0" />
              <span className="truncate">{statusMessage ?? 'Local notes'}</span>
            </div>
            <Button
              variant="icon"
              size="sm"
              onClick={onImportMarkdown}
              title="Import Markdown folder"
            >
              <FileInput size={16} />
            </Button>
            <Button
              variant="icon"
              size="sm"
              onClick={onExportMarkdown}
              title="Export Markdown folder"
            >
              <FileOutput size={16} />
            </Button>
            <Button
              variant="icon"
              size="sm"
              onClick={onOpenSettings}
              title="Settings"
            >
              <Settings size={16} />
            </Button>
          </div>
        </div>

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

        {isOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            title="Drag to resize, double-click to reset"
            onPointerDown={handleResizePointerDown}
            onPointerMove={handleResizePointerMove}
            onPointerUp={handleResizePointerUp}
            onDoubleClick={onWidthReset}
            className="absolute inset-y-0 right-0 z-20 hidden w-1 cursor-col-resize touch-none bg-transparent transition-colors hover:bg-app-accent/40 md:block"
          />
        )}
      </aside>
    </>
  );
};
