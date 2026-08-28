import { FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '../Button';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (title: string) => void;
}

export const NewNoteModal = ({ open, onClose, onCreate }: Props) => {
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (open) {
      setTitle('');
    }
  }, [open]);

  const trimmedTitle = title.trim();

  const handleSubmit = () => {
    if (!trimmedTitle) return;
    onCreate(trimmedTitle);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-[min(420px,94vw)] rounded-lg border border-app-border-strong bg-app-window shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-app-text-primary">
            <FileText size={16} className="text-app-accent" />
            New Note
          </h2>
          <Button variant="icon" size="sm" onClick={onClose} title="Close">
            <X size={16} />
          </Button>
        </div>

        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-app-text-secondary">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Note title"
              autoFocus
              onFocus={(e) => e.target.select()}
              className="w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 text-sm text-app-text-primary transition-colors outline-none hover:border-app-accent focus:border-app-accent"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleSubmit}
              disabled={!trimmedTitle}
            >
              Create
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
