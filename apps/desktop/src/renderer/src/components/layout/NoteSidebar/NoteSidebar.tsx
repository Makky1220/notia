import { useState, type RefObject } from 'react';
import {
  Folder,
  Calendar,
  Search,
  Settings,
  SquarePen,
  FolderPlus,
  Tag as TagIcon,
  Trash2,
  X,
  FolderOpen,
  FileText,
  FileInput,
  FileOutput,
} from 'lucide-react';
import {
  type DailyNoteEntry,
  type NoteMeta,
  type SearchResult,
  type Tag,
  type TrashedNote,
  type TreeItem,
} from '#preload/index.d';
import { displayNoteTitle } from '../../../lib/note-title';
import { TreeItem as TreeItemView } from '../TreeItem';
import { TagList } from '../TagList';
import { TrashList } from '../TrashList';
import { ContextMenu } from '../../ui/ContextMenu';
import { DailyCalendar } from '../../calendar/DailyCalendar';
import { Button } from '../../ui/Button';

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
  sidebarTab: 'file' | 'calendar' | 'tags' | 'trash';
  onSidebarTabChange: (tab: 'file' | 'calendar' | 'tags' | 'trash') => void;
  tree: TreeItem[];
  selectedNote: NoteMeta | null;
  onSelectNote: (note: TreeItem) => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
  onCreateDailyNote: () => void;
  onDeleteNode: (node: TreeItem) => void;
  onRenameNode: (node: TreeItem, newName: string) => void;
  onOpenSettings: () => void;
  onImportMarkdown: () => void;
  onExportMarkdown: () => void;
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
  tags: Tag[];
  selectedTagIds: string[];
  onToggleTag: (id: string) => void;
  onCreateTag: (name: string) => void;
  onRenameTag: (id: string, name: string) => void;
  onDeleteTag: (id: string) => void;
  onClearSelection: () => void;
  tagFilteredNotes: NoteMeta[];
  isTagFiltering: boolean;
  trashedNotes: TrashedNote[];
  onRestoreTrash: (id: string) => void;
  onPurgeTrash: (id: string) => void;
  onPurgeAllTrash: () => void;
}

export const NoteSidebar = ({
  isOpen,
  onClose,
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
  onOpenSettings,
  onImportMarkdown,
  onExportMarkdown,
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
  onToggleTag,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onClearSelection,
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
  const isSearching = searchQuery.trim().length > 0;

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
        className={`fixed inset-y-0 left-0 z-50 flex transform flex-col bg-app-sidebar text-app-text-primary transition-all duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:inset-y-0 md:mt-0 md:translate-x-0 md:transform-none ${
          isOpen ? 'md:w-64' : 'md:w-0 md:overflow-hidden'
        }`}
      >
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-10 min-w-[16rem] shrink-0 cursor-default items-center px-4"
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
              onClick={() => onSidebarTabChange('tags')}
              className={`rounded-none ${
                sidebarTab === 'tags'
                  ? 'text-app-accent border-b-2 border-app-accent'
                  : ''
              }`}
            >
              <TagIcon size={14} />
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
          </div>
        </div>

        {sidebarTab === 'file' && (
          <>
            <div className="flex min-w-[16rem] items-center gap-1 border-b border-app-border-strong px-2 py-2">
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

            <div className="min-w-[16rem] flex-1 overflow-y-auto px-2 py-1">
              {isTagFiltering ? (
                <>
                  <div className="sticky top-0 z-10 mb-1 flex items-center justify-between gap-2 rounded-md bg-app-sidebar px-2 py-1.5 text-[10px] text-app-text-muted">
                    <span className="truncate">
                      {tagFilteredNotes.length} tagged notes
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
                      className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-app-text-muted transition-colors hover:bg-app-hover hover:text-app-text-secondary"
                    >
                      <FileText size={12} className="shrink-0" />
                      <span className="truncate">
                        {displayNoteTitle(note.title)}
                      </span>
                    </button>
                  ))}

                  {tagFilteredNotes.length === 0 && (
                    <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
                      <TagIcon size={28} />
                      <p className="text-xs">No notes with these tags</p>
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
                      className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left text-sm text-app-text-muted transition-colors hover:bg-app-hover hover:text-app-text-secondary"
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
                      expandedFolders={expandedFolders}
                      onToggleFolder={onToggleFolder}
                      onContextMenu={handleContextMenu}
                      renameTarget={renameTarget}
                      onClearRenameTarget={() => setRenameTarget(null)}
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
          </>
        )}

        {sidebarTab === 'calendar' && (
          <div className="min-w-[16rem] flex-1 overflow-y-auto">
            <DailyCalendar
              dailyNotes={dailyNotes}
              onSelectNote={onCalendarSelectNote}
              onCreateDailyNote={onCalendarCreateDailyNote}
            />
          </div>
        )}

        {sidebarTab === 'tags' && (
          <div className="min-w-[16rem] flex-1 overflow-y-auto">
            <TagList
              tags={tags}
              selectedTagIds={selectedTagIds}
              onToggleTag={onToggleTag}
              onCreateTag={onCreateTag}
              onRenameTag={onRenameTag}
              onDeleteTag={onDeleteTag}
              onClearSelection={onClearSelection}
            />
          </div>
        )}

        {sidebarTab === 'trash' && (
          <div className="min-w-[16rem] flex-1 overflow-y-auto">
            <TrashList
              notes={trashedNotes}
              onRestore={onRestoreTrash}
              onPurge={onPurgeTrash}
              onPurgeAll={onPurgeAllTrash}
            />
          </div>
        )}

        <div className="min-w-[16rem] shrink-0 border-t border-app-border-strong px-2 py-2">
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
      </aside>
    </>
  );
};
