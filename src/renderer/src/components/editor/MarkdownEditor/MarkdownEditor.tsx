import { useCallback, useEffect, useRef, useState } from 'react';
import { type EditorView } from '@codemirror/view';
import { type ViewMode } from '@/lib/types';

import { Editor } from '../Editor';
import { MarkdownToolbar } from '../MarkdownToolbar';
import { Preview } from '../Preview';

interface Props {
  title: string;
  content: string;
  viewMode: ViewMode;
  vimEnabled?: boolean;
  onTitleChange: (title: string) => void;
  onContentChange: (content: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
}

export const MarkdownEditor = ({
  title,
  content,
  viewMode,
  vimEnabled,
  onTitleChange,
  onContentChange,
  onViewModeChange,
}: Props) => {
  const [editorView, setEditorView] = useState<EditorView | undefined>(
    undefined,
  );
  const [previewScrollEl, setPreviewScrollEl] = useState<HTMLDivElement | null>(
    null,
  );
  const contentRef = useRef(content);

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  const handleContentChange = useCallback(
    (next: string) => {
      onContentChange(next);
    },
    [onContentChange],
  );

  const handleTitleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      (e.target as HTMLInputElement).blur();
    }
  }, []);

  const handleCheckboxToggle = useCallback(
    (line: number, checked: boolean) => {
      if (!editorView) return;
      const doc = editorView.state.doc;
      const lineObj = doc.line(line);
      const lineText = lineObj.text;

      const target = checked ? '[ ]' : '[x]';
      const replacement = checked ? '[x]' : '[ ]';
      const idx = lineText.indexOf(target);
      if (idx === -1) return;

      const from = lineObj.from + idx;
      const to = from + 3;

      editorView.dispatch({
        changes: { from, to, insert: replacement },
      });
    },
    [editorView],
  );

  useEffect(() => {
    const elements = [editorView?.scrollDOM, previewScrollEl].filter(
      (el): el is HTMLElement => !!el,
    );
    if (elements.length === 0) return;

    const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    const showScrollbar = (el: HTMLElement) => {
      el.classList.add('scrolling');
      const existing = timers.get(el);
      if (existing) clearTimeout(existing);
      timers.set(
        el,
        setTimeout(() => el.classList.remove('scrolling'), 2000),
      );
    };

    const handlers = elements.map((el) => {
      const handler = () => showScrollbar(el);
      el.addEventListener('scroll', handler, { passive: true });
      return { el, handler };
    });

    return () => {
      for (const { el, handler } of handlers) {
        el.removeEventListener('scroll', handler);
        el.classList.remove('scrolling');
      }
      for (const t of timers.values()) clearTimeout(t);
    };
  }, [editorView, previewScrollEl]);

  useEffect(() => {
    if (viewMode !== 'split' || !editorView || !previewScrollEl) return;
    const editorScroll = editorView.scrollDOM;
    if (!editorScroll.isConnected) return;

    let syncing = false;

    const applySync = (source: HTMLElement, target: HTMLElement) => {
      if (syncing) {
        syncing = false;
        return;
      }
      const sourceMax = source.scrollHeight - source.clientHeight;
      const targetMax = target.scrollHeight - target.clientHeight;
      if (sourceMax <= 0 || targetMax <= 0) return;
      const next = (source.scrollTop / sourceMax) * targetMax;
      if (Math.abs(next - target.scrollTop) < 1) return;
      syncing = true;
      target.scrollTop = next;
    };

    const onEditorScroll = () => applySync(editorScroll, previewScrollEl);
    const onPreviewScroll = () => applySync(previewScrollEl, editorScroll);

    editorScroll.addEventListener('scroll', onEditorScroll, { passive: true });
    previewScrollEl.addEventListener('scroll', onPreviewScroll, {
      passive: true,
    });

    return () => {
      editorScroll.removeEventListener('scroll', onEditorScroll);
      previewScrollEl.removeEventListener('scroll', onPreviewScroll);
    };
  }, [viewMode, editorView, previewScrollEl]);

  return (
    <div className="relative flex h-full w-full flex-col bg-app-bg">
      <div className="flex shrink-0 items-center border-b border-app-border bg-app-surface-hover px-4 py-2">
        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          onKeyDown={handleTitleKeyDown}
          className="flex-1 bg-transparent text-lg font-semibold text-app-text-primary outline-none placeholder:text-app-text-muted focus:ring-0"
          placeholder="Note title"
        />
      </div>
      <MarkdownToolbar
        editorView={editorView}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
      />
      <div className="flex min-h-0 flex-1">
        {(viewMode === 'editor' || viewMode === 'split') && (
          <div className="min-w-0 flex-1 border-r border-app-border">
            <Editor
              initialDoc={contentRef.current}
              vimEnabled={vimEnabled}
              onChange={handleContentChange}
              onViewReady={setEditorView}
            />
          </div>
        )}
        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            ref={setPreviewScrollEl}
            className="preview-scroll min-w-0 flex-1 overflow-auto bg-app-bg"
          >
            <div className="prose prose-invert max-w-none px-6 py-4">
              <Preview doc={content} onCheckboxToggle={handleCheckboxToggle} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
