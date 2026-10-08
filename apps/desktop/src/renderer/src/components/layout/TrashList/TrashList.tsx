import { FileText, RotateCcw, Trash2 } from 'lucide-react';
import { type TrashedNote } from '#preload/index.d';

import { displayNoteTitle } from '../../../lib/note-title';
import { Button } from '../../ui/Button';

interface Props {
  /** ゴミ箱一覧（`deleted_at` 有り / `purged_at` 無し、新しい順）。 */
  notes: TrashedNote[];
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
  /** ゴミ箱を空にする（全件 purge）。 */
  onPurgeAll: () => void;
}

function formatDeletedAt(timestamp: number): string {
  return new Date(timestamp).toLocaleString();
}

export const TrashList = ({
  notes,
  onRestore,
  onPurge,
  onPurgeAll,
}: Props) => {
  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-10 bg-app-sidebar">
        <div className="flex items-center justify-between gap-2 border-b border-app-border-strong px-2 py-2">
          <span className="truncate text-[10px] text-app-text-muted">
            {notes.length} trashed
          </span>
          {notes.length > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={onPurgeAll}
              title="Empty trash (permanently delete all)"
              aria-label="Empty trash"
            >
              <Trash2 size={12} />
              Empty
            </Button>
          )}
        </div>
      </div>

      <div className="px-2 py-1">
        {notes.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-app-text-muted">
            <Trash2 size={28} />
            <p className="text-xs">Trash is empty</p>
            <p className="px-4 text-center text-[10px]">
              Deleted notes land here so you can restore or permanently delete
              them.
            </p>
          </div>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className="flex items-center gap-1 rounded-md px-2 py-1.5"
            >
              <FileText size={12} className="shrink-0 text-app-text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-app-text-secondary">
                  {displayNoteTitle(note.title)}
                </p>
                <p className="truncate text-[10px] text-app-text-muted">
                  Deleted {formatDeletedAt(note.deletedAt)}
                </p>
              </div>
              <Button
                variant="icon"
                size="sm"
                onClick={() => onRestore(note.id)}
                title="Restore"
                aria-label={`Restore ${displayNoteTitle(note.title)}`}
              >
                <RotateCcw size={14} />
              </Button>
              <Button
                variant="icon"
                size="sm"
                onClick={() => onPurge(note.id)}
                title="Delete permanently"
                aria-label={`Purge ${displayNoteTitle(note.title)}`}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};