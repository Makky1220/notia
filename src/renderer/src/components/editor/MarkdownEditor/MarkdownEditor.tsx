import { useCallback, useEffect, useRef, useState } from 'react';
import { type EditorView } from '@codemirror/view';
import { type EditorTab, type ViewMode } from '#preload/index.d';

import { Editor } from '../Editor';
import { MarkdownToolbar } from '../MarkdownToolbar';
import { Preview } from '../Preview';

interface Props {
  activeTab: EditorTab | null;
  viewMode: ViewMode;
  onContentChange: (tabId: string, content: string) => void;
  onSave: (tabId: string, content: string) => void;
  onRename: (noteId: string, newTitle: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  saveRequest?: number;
  onEditorViewReady?: (view: EditorView) => void;
}

export const MarkdownEditor = ({
  activeTab,
  viewMode,
  onContentChange,
  onSave,
  onRename,
  onViewModeChange,
  saveRequest = 0,
  onEditorViewReady,
}: Props) => {
  const [editorView, setEditorView] = useState<EditorView | undefined>(
    undefined,
  );
  const [previewScrollEl, setPreviewScrollEl] = useState<HTMLDivElement | null>(
    null,
  );
  const [editingTitle, setEditingTitle] = useState('');
  const saveTimerRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    tabId: string;
    content: string;
  } | null>(null);
  const prevSaveRef = useRef<{ tabId: string; content: string }>({
    tabId: '',
    content: '',
  });
  const prevSyncVersionRef = useRef(0);
  const lastSaveRequestRef = useRef(0);
  // 同期 pull で置き換えられたときは Editor を再マウントして新しい内容を見せる
  const syncVersion = activeTab?.syncVersion ?? 0;

  useEffect(() => {
    setEditingTitle(activeTab?.note?.title ?? '');
  }, [activeTab?.note?.title]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current.timer);
        saveTimerRef.current = null;
      }
    };
  }, []);

  const handleContentChange = useCallback(
    (content: string) => {
      if (!activeTab || activeTab.type !== 'note') return;
      onContentChange(activeTab.id, content);
    },
    [activeTab, onContentChange],
  );

  const handleTitleBlur = useCallback(() => {
    if (!activeTab || activeTab.type !== 'note' || !activeTab.note) return;
    if (editingTitle.trim() && editingTitle !== activeTab.note.title) {
      onRename(activeTab.note.id, editingTitle.trim());
    } else {
      setEditingTitle(activeTab.note.title);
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

    // 同期 pull で置き換えられた内容の差分は自動保存しない（echo 防止）。
    if (prevSyncVersionRef.current !== syncVersion) {
      prevSyncVersionRef.current = syncVersion;
      prevSaveRef.current = { tabId, content: current };
      return;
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
  }, [activeTab?.id, activeTab?.type, activeTab?.content, syncVersion, onSave]);

  useEffect(() => {
    if (!saveRequest || saveRequest === lastSaveRequestRef.current) return;
    lastSaveRequestRef.current = saveRequest;
    const pending = saveTimerRef.current;
    if (pending) {
      clearTimeout(pending.timer);
      saveTimerRef.current = null;
      onSave(pending.tabId, pending.content);
    }
  }, [saveRequest, onSave]);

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

  return (
    <div className="flex h-full w-full flex-col bg-app-bg">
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
              key={`${activeTab.id}:${syncVersion}`}
              initialDoc={activeTab.content ?? ''}
              onChange={handleContentChange}
              onViewReady={(view) => {
                setEditorView(view);
                onEditorViewReady?.(view);
              }}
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
                onCheckboxToggle={handleCheckboxToggle}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
