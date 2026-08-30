import { useCallback, useEffect, useRef, useState } from 'react';
import { type EditorView } from '@codemirror/view';
import { type EditorTab, type ViewMode } from '@/lib/types';

import { Editor } from '../Editor';
import { MarkdownToolbar } from '../MarkdownToolbar';
import { Preview } from '../Preview';
import { DiffView } from '../../git/DiffView';
import { type ImportedImageInfo, useImageDrop } from '@/hooks/useImageDrop';

interface Props {
  activeTab: EditorTab | null;
  viewMode: ViewMode;
  vimEnabled?: boolean;
  notesFolder: string;
  onContentChange: (tabId: string, content: string) => void;
  onSave: (tabId: string, content: string) => void;
  onRename: (notePath: string, newTitle: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onImagesImported?: () => void;
}

export const MarkdownEditor = ({
  activeTab,
  viewMode,
  vimEnabled,
  notesFolder,
  onContentChange,
  onSave,
  onRename,
  onViewModeChange,
  onImagesImported,
}: Props) => {
  const [editorView, setEditorView] = useState<EditorView | undefined>(
    undefined,
  );
  const [previewScrollEl, setPreviewScrollEl] = useState<HTMLDivElement | null>(
    null,
  );
  const [editingTitle, setEditingTitle] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const importNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const saveTimerRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    tabId: string;
    content: string;
  } | null>(null);
  const prevSaveRef = useRef<{ tabId: string; content: string }>({
    tabId: '',
    content: '',
  });
  const contentRef = useRef(activeTab?.content ?? '');

  useEffect(() => {
    setEditingTitle(activeTab?.note?.name ?? '');
  }, [activeTab?.note?.name]);

  useEffect(() => {
    contentRef.current = activeTab?.content ?? '';
  }, [activeTab?.content]);

  useEffect(() => {
    return () => {
      if (importNoticeTimerRef.current) {
        clearTimeout(importNoticeTimerRef.current);
        importNoticeTimerRef.current = null;
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current.timer);
        saveTimerRef.current = null;
      }
    };
  }, []);

  const handleSnippetsReady = useCallback(
    (snippets: string[]) => {
      if (!activeTab || activeTab.type !== 'note') return;
      if (editorView) {
        const text = snippets.join('\n');
        const { from } = editorView.state.selection.main;
        editorView.dispatch({
          changes: { from, insert: text },
          selection: { anchor: from, head: from + text.length },
        });
        editorView.focus();
      } else {
        const base = contentRef.current;
        const sep = base === '' || base.endsWith('\n') ? '' : '\n';
        onContentChange(activeTab.id, `${base}${sep}${snippets.join('\n')}\n`);
      }
    },
    [activeTab, editorView, onContentChange],
  );

  const { isDragging } = useImageDrop({
    enabled: activeTab?.type === 'note',
    notesFolder,
    activeNotePath:
      activeTab?.type === 'note' ? (activeTab.note?.path ?? null) : null,
    onSnippetsReady: handleSnippetsReady,
    onImported: (imported) => {
      onImagesImported?.();
      const labels = imported.map((img) => `assets/${img.name}`).join(', ');
      setImportNotice(labels);
      if (importNoticeTimerRef.current) {
        clearTimeout(importNoticeTimerRef.current);
      }
      importNoticeTimerRef.current = setTimeout(() => {
        setImportNotice(null);
        importNoticeTimerRef.current = null;
      }, 3000);
    },
  });

  const handleContentChange = useCallback(
    (content: string) => {
      if (!activeTab || activeTab.type !== 'note') return;
      onContentChange(activeTab.id, content);
    },
    [activeTab, onContentChange],
  );

  const handleTitleBlur = useCallback(() => {
    if (!activeTab || activeTab.type !== 'note' || !activeTab.note) return;
    if (editingTitle.trim() && editingTitle !== activeTab.note.name) {
      onRename(activeTab.note.path, editingTitle.trim());
    } else {
      setEditingTitle(activeTab.note.name);
    }
  }, [activeTab, editingTitle, onRename]);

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
    const tabId = activeTab?.id;
    if (!tabId || activeTab?.type !== 'note') return;
    const current = activeTab.content ?? '';
    const prev = prevSaveRef.current;

    if (saveTimerRef.current && saveTimerRef.current.tabId !== tabId) {
      const pending = saveTimerRef.current;
      clearTimeout(pending.timer);
      saveTimerRef.current = null;
      onSave(pending.tabId, pending.content);
    }

    if (prev.tabId === tabId && prev.content !== current) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current.timer);
      saveTimerRef.current = {
        tabId,
        content: current,
        timer: setTimeout(() => {
          onSave(tabId, current);
          saveTimerRef.current = null;
        }, 500),
      };
    }

    prevSaveRef.current = { tabId, content: current };
  }, [activeTab?.id, activeTab?.type, activeTab?.content, onSave]);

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

  if (!activeTab) {
    return (
      <div className="flex h-full items-center justify-center bg-app-bg text-app-text-muted">
        Please select a note
      </div>
    );
  }

  if (activeTab.type === 'diff') {
    return (
      <div className="flex h-full bg-app-bg">
        <DiffView
          diffContent={activeTab.diffContent ?? ''}
          filePath={activeTab.diffFilePath ?? ''}
        />
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col bg-app-bg">
      <div className="flex shrink-0 items-center border-b border-app-border bg-app-surface-hover px-4 py-2">
        <input
          type="text"
          value={editingTitle}
          onChange={(e) => setEditingTitle(e.target.value)}
          onBlur={handleTitleBlur}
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
              initialDoc={activeTab.content ?? ''}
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
              <Preview
                doc={activeTab.content ?? ''}
                notePath={
                  activeTab.type === 'note' ? activeTab.note?.path : null
                }
                onCheckboxToggle={handleCheckboxToggle}
              />
            </div>
          </div>
        )}
      </div>
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-app-bg/70">
          <div className="rounded-lg border border-app-accent bg-app-surface px-6 py-4 text-sm font-medium text-app-text-primary shadow-lg">
            Drop to insert image(s)
          </div>
        </div>
      )}
      {importNotice && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-lg border border-app-accent bg-app-surface px-3 py-2 text-xs font-medium text-app-text-primary shadow-lg">
          画像を保存しました: {importNotice}
        </div>
      )}
    </div>
  );
};
