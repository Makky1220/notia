import { Plus, Trash2, FileText, FolderCog } from 'lucide-react';
import { type NoteFile } from '../../../preload/index.d';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  folderPath: string;
  notes: NoteFile[];
  selectedNote: NoteFile | null;
  onSelectNote: (note: NoteFile) => void;
  onCreateNote: () => void;
  onDeleteNote: (note: NoteFile) => void;
  onChangeFolder: () => void;
}

const Sidebar = ({
  isOpen,
  onClose,
  folderPath,
  notes,
  selectedNote,
  onSelectNote,
  onCreateNote,
  onDeleteNote,
  onChangeFolder,
}: Props) => {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-md md:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex transform flex-col bg-gray-900 text-white transition-all duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:relative md:inset-y-0 md:mt-0 md:translate-x-0 md:transform-none ${
          isOpen ? 'md:w-64' : 'md:w-0 md:overflow-hidden'
        }`}
      >
        <div
          style={{ WebkitAppRegion: 'drag' } as any}
          className="flex h-10 min-w-[16rem] shrink-0 cursor-default items-center justify-between px-4"
        >
          <span className="ml-16 text-xs font-semibold tracking-wider text-slate-400">
            <h1 className="text-xl">All Notes</h1>
          </span>
          <button
            onClick={onChangeFolder}
            style={{ WebkitAppRegion: 'no-drag' } as any}
            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-[#313244] hover:text-slate-200"
            title="Change the folder"
          >
            <FolderCog size={16} />
          </button>
        </div>

        <div className="min-w-[16rem] px-4 pb-2">
          <button
            onClick={onCreateNote}
            className="flex h-8 w-full items-center justify-center gap-2 rounded-md bg-cyan-600 text-sm text-white transition-colors hover:bg-cyan-500"
          >
            <Plus size={16} />
            <span>New Note</span>
          </button>
        </div>

        {folderPath && (
          <div className="min-w-[16rem] truncate px-4 pb-2 text-[10px] text-slate-500">
            {folderPath}
          </div>
        )}

        <div className="min-w-[16rem] flex-1 overflow-y-auto px-2">
          {notes.map((note) => (
            <div
              key={note.path}
              className={`group flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
                selectedNote?.path === note.path
                  ? 'bg-[#313244] text-[#cdd6f4]'
                  : 'text-slate-400 hover:bg-[#262637] hover:text-slate-200'
              }`}
              onClick={() => onSelectNote(note)}
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileText size={14} className="shrink-0 text-slate-500" />
                <span className="truncate">{note.name}</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteNote(note);
                }}
                className="shrink-0 rounded p-1 text-slate-600 opacity-0 transition-all hover:bg-red-500/20 hover:text-red-400 group-hover:opacity-100"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}

          {notes.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-12 text-slate-600">
              <FileText size={32} />
              <p className="text-xs">No notes found</p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
