import { useEffect, useRef, useState } from 'react';
import { getCurrentWebview } from '@tauri-apps/api/webview';

import { markdownImage, relativeImagePath } from '@/lib/image-import';

type DragDropEventPayload =
  | { type: 'enter' | 'drop'; paths?: string[] }
  | { type: 'over' | 'leave' };

export function parseDragDropEvent(
  event: unknown,
): DragDropEventPayload | null {
  const payload = (event as { payload?: DragDropEventPayload } | null)?.payload;
  return payload && typeof payload.type === 'string' ? payload : null;
}

export interface UseImageDropParams {
  enabled: boolean;
  notesFolder: string;
  activeNotePath: string | null;
  onSnippetsReady: (snippets: string[]) => void;
  onImported?: () => void;
}

export function useImageDrop({
  enabled,
  notesFolder,
  activeNotePath,
  onSnippetsReady,
  onImported,
}: UseImageDropParams) {
  const [isDragging, setIsDragging] = useState(false);
  const paramsRef = useRef({
    enabled,
    notesFolder,
    activeNotePath,
    onSnippetsReady,
    onImported,
  });

  useEffect(() => {
    paramsRef.current = {
      enabled,
      notesFolder,
      activeNotePath,
      onSnippetsReady,
      onImported,
    };
  }, [enabled, notesFolder, activeNotePath, onSnippetsReady, onImported]);

  useEffect(() => {
    const hasTauri =
      typeof window !== 'undefined' &&
      '__TAURI_INTERNALS__' in (window as Record<string, unknown>);
    if (!hasTauri) return;

    let enterTimer: ReturnType<typeof setTimeout> | undefined;

    const handleDrop = async (paths: string[]) => {
      const {
        enabled,
        notesFolder,
        activeNotePath,
        onSnippetsReady,
        onImported,
      } = paramsRef.current;
      if (!enabled || !activeNotePath || !notesFolder) return;

      const assetsDir = `${notesFolder.replace(/[\\/]+$/, '')}/assets`;
      const snippets: string[] = [];
      for (const sourcePath of paths) {
        try {
          const imported = await window.api.importImage(sourcePath, assetsDir);
          const rel = relativeImagePath(activeNotePath, imported.path);
          snippets.push(markdownImage(imported.name, rel));
        } catch (err) {
          console.error('Failed to import image', err);
        }
      }
      if (snippets.length === 0) return;
      onSnippetsReady(snippets);
      onImported?.();
    };

    let unlisten: (() => void) | undefined;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = parseDragDropEvent(event);
        if (!payload) return;
        switch (payload.type) {
          case 'enter':
          case 'over':
            if (!enterTimer) {
              enterTimer = setTimeout(() => setIsDragging(true), 100);
            }
            break;
          case 'leave':
            if (enterTimer) clearTimeout(enterTimer);
            enterTimer = undefined;
            setIsDragging(false);
            break;
          case 'drop':
            if (enterTimer) clearTimeout(enterTimer);
            enterTimer = undefined;
            setIsDragging(false);
            void handleDrop(payload.paths ?? []);
            break;
          default:
            break;
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch((err) => {
        console.error('Failed to subscribe to drag & drop events', err);
      });

    return () => {
      if (enterTimer) clearTimeout(enterTimer);
      unlisten?.();
    };
  }, []);

  return { isDragging };
}
