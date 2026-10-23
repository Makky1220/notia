import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface ImageViewerProps {
  src: string;
  alt?: string;
  onClose: () => void;
}

/**
 * Fullscreen image overlay.
 *
 * Rendered through a portal on `document.body` so it escapes the preview's
 * scroll container. Closes on Escape, a backdrop mousedown (never a click on
 * the image itself), or the close button, and restores focus to the element
 * that opened it.
 */
export const ImageViewer = ({ src, alt = '', onClose }: ImageViewerProps) => {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    return () => {
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onCloseRef.current();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (typeof document === 'undefined') return null;

  const label = alt === '' ? 'Image preview' : `Image preview: ${alt}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-8"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        ref={closeButtonRef}
        type="button"
        className="image-viewer-close absolute right-5 top-5 rounded-full bg-black/50 p-2 text-white transition-colors hover:bg-black/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        aria-label="Close image preview"
        onClick={onClose}
      >
        <X size={20} />
      </button>
      <img
        className="image-viewer-image max-h-full max-w-full object-contain"
        src={src}
        alt={alt}
      />
    </div>,
    document.body,
  );
};
