import { X, Image as ImageIcon } from 'lucide-react';
import { useEffect } from 'react';

import { toAssetUrl } from '@/lib/asset-url';
import { Button } from '../../ui/Button';

interface Props {
  open: boolean;
  title: string;
  path: string;
  onClose: () => void;
}

export const ImagePreviewModal = ({ open, title, path, onClose }: Props) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/70 p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-app-border-strong bg-app-window shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-app-text-primary">
            <ImageIcon size={16} className="shrink-0" />
            <span className="truncate">{title}</span>
          </h2>
          <Button variant="icon" size="sm" onClick={onClose} title="Close">
            <X size={16} />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black/40 p-4">
          <img
            src={toAssetUrl(path)}
            alt={title}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      </div>
    </div>
  );
};
