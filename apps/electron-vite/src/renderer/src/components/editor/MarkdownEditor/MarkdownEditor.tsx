import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Tag as TagIcon, X } from 'lucide-react';
import { type EditorView } from '@codemirror/view';
import { type EditorTab, type Tag, type ViewMode } from '#preload/index.d';
import { type AttachImageInput, type AttachImageResult } from '#shared/image';

import { attachInputForFile, insertImages } from '#renderer/lib/image-insert';
import { Button } from '../../ui/Button';
import { Editor } from '../Editor';
import { MarkdownToolbar } from '../MarkdownToolbar';
import { Preview } from '../Preview';

/** `noteTags` 未指定時に使う空配列（毎レンダーで作り直すと useMemo の依存が揺れる）。 */
const NO_TAGS: Tag[] = [];

/** 添付失敗の理由を 1 行の通知メッセージにする。 */
function imageErrorMessage(reason: unknown): string {
  if (typeof reason === 'string' && reason !== '') return reason;
  if (reason instanceof Error && reason.message !== '') return reason.message;
  return 'Failed to insert image';
}

interface Props {
  activeTab: EditorTab | null;
  viewMode: ViewMode;
  /** エディタペインで Markdown をインライン整形表示する。 */
  livePreview?: boolean;
  /** Vim キーバインドモードを有効化する。 */
  vimMode?: boolean;
  onContentChange: (tabId: string, content: string) => void;
  onSave: (tabId: string, content: string) => void;
  onRename: (noteId: string, newTitle: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  saveRequest?: number;
  /** 値が増えるたびにタイトル入力欄へフォーカスする（新規ノート作成時に使う）。 */
  titleFocusRequest?: number;
  onEditorViewReady?: (view: EditorView) => void;
  noteTags?: Tag[];
  allTags?: Tag[];
  onAddTag?: (tagId: string) => void;
  onRemoveTag?: (tagId: string) => void;
  /** 画像ファイルを vault へ保存する（main の `image:attach`）。 */
  onAttachImage?: (input: AttachImageInput) => Promise<AttachImageResult>;
  /** ツールバー / スラッシュコマンドからファイル選択を開く。 */
  onPickImages?: () => void;
  /** dropped / pasted `File` の絶対パスを解決する。 */
  getPathForFile?: (file: File) => string;
  /** 画像挿入の失敗をユーザーへ通知する。 */
  onImageError?: (message: string) => void;
}

export const MarkdownEditor = ({
  activeTab,
  viewMode,
  livePreview = false,
  vimMode = false,
  onContentChange,
  onSave,
  onRename,
  onViewModeChange,
  saveRequest = 0,
  titleFocusRequest = 0,
  onEditorViewReady,
  noteTags,
  allTags,
  onAddTag,
  onRemoveTag,
  onAttachImage,
  onPickImages,
  getPathForFile,
  onImageError,
}: Props) => {
  const [editorView, setEditorView] = useState<EditorView | undefined>(
    undefined,
  );
  const [previewScrollEl, setPreviewScrollEl] = useState<HTMLDivElement | null>(
    null,
  );
  const [editingTitle, setEditingTitle] = useState('');
  const [pendingTagId, setPendingTagId] = useState('');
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
  const lastTitleFocusRef = useRef(0);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  // 同期 pull で置き換えられたときは Editor を再マウントして新しい内容を見せる
  const syncVersion = activeTab?.syncVersion ?? 0;

  useEffect(() => {
    setEditingTitle(activeTab?.note?.title ?? '');
  }, [activeTab?.note?.title]);

  const assignedTags = noteTags ?? NO_TAGS;
  /** 割り当て済みのタグは選択肢から外す（同じタグを二重に付けない）。 */
  const tagOptions = useMemo(() => {
    const assigned = new Set(assignedTags.map((t) => t.id));
    return (allTags ?? []).filter((t) => !assigned.has(t.id));
  }, [allTags, assignedTags]);

  // 選択肢から外れた値を保持したまま送信しないよう、現在の選択肢に限定する
  const selectedTagId = tagOptions.some((t) => t.id === pendingTagId)
    ? pendingTagId
    : '';

  const handleAddTag = useCallback(() => {
    if (!selectedTagId) return;
    onAddTag?.(selectedTagId);
    setPendingTagId('');
  }, [onAddTag, selectedTagId]);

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

  /**
   * ドロップ / 貼り付けされた画像を main で保存し、成功分だけ元の順序で
   * 挿入する。1 枚の失敗が他の画像をブロックしないよう allSettled を使う。
   */
  const handleAttachFiles = useCallback(
    async (files: File[], pos: number) => {
      if (!onAttachImage) return;
      const view = editorView;
      if (!view || !view.dom.isConnected) return;

      const settled = await Promise.allSettled(
        files.map(async (file) => {
          const input = await attachInputForFile(file, getPathForFile);
          return onAttachImage(input);
        }),
      );

      const relPaths: string[] = [];
      for (const result of settled) {
        if (result.status === 'fulfilled') {
          relPaths.push(result.value.relPath);
        } else {
          onImageError?.(imageErrorMessage(result.reason));
        }
      }

      if (relPaths.length > 0) insertImages(view, relPaths, pos);
    },
    [editorView, getPathForFile, onAttachImage, onImageError],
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

  // 新規ノート作成時はタイトル入力欄にカーソルを置く（無題ノートのまま命名できるようにする）
  useEffect(() => {
    if (!titleFocusRequest || titleFocusRequest === lastTitleFocusRef.current)
      return;
    // まだタブが切り替わっていない（入力欄 unmount 中）なら要求を消費せず待つ
    const input = titleInputRef.current;
    if (!input) return;
    lastTitleFocusRef.current = titleFocusRequest;
    input.focus();
  }, [titleFocusRequest, activeTab?.note?.id]);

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
      <div className="flex shrink-0 items-center border-b border-app-border bg-app-bg px-4 py-2">
        <input
          ref={titleInputRef}
          type="text"
          value={editingTitle}
          onChange={(e) => setEditingTitle(e.target.value)}
          onBlur={handleTitleBlur}
          onKeyDown={handleTitleKeyDown}
          className="flex-1 bg-transparent text-lg font-semibold text-app-text-primary outline-none placeholder:text-app-text-muted focus:ring-0"
          placeholder="Note title"
        />
      </div>
      {(assignedTags.length > 0 || tagOptions.length > 0) && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-app-border bg-app-bg px-4 py-1.5">
          {assignedTags.map((tag) => (
            <span
              key={tag.id}
              className="flex max-w-[12rem] items-center gap-1 rounded-full border border-app-border bg-app-surface px-2 py-0.5 text-xs text-app-text-secondary"
            >
              <TagIcon size={11} className="shrink-0 text-app-accent" />
              <span className="truncate">{tag.name}</span>
              {onRemoveTag && (
                <button
                  type="button"
                  onClick={() => onRemoveTag(tag.id)}
                  aria-label={`Remove tag ${tag.name}`}
                  className="shrink-0 rounded p-0.5 text-app-text-muted hover:bg-app-hover hover:text-app-text-primary"
                >
                  <X size={11} />
                </button>
              )}
            </span>
          ))}

          {tagOptions.length > 0 && onAddTag && (
            <div className="flex items-center gap-1">
              <select
                value={selectedTagId}
                onChange={(e) => setPendingTagId(e.target.value)}
                aria-label="Add tag"
                className="h-6 max-w-[10rem] rounded border border-app-border bg-app-surface px-1 text-xs text-app-text-primary outline-none focus:border-app-accent"
              >
                <option value="">Add tag…</option>
                {tagOptions.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.name}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleAddTag}
                disabled={!selectedTagId}
                title="Assign tag"
                aria-label="Assign tag"
              >
                <Plus size={12} />
              </Button>
            </div>
          )}
        </div>
      )}
      <MarkdownToolbar
        editorView={editorView}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
        onPickImages={onPickImages}
      />
      <div className="flex min-h-0 flex-1">
        {(viewMode === 'editor' || viewMode === 'split') && (
          <div className="min-w-0 flex-1 border-r border-app-border">
            <Editor
              key={`${activeTab.id}:${syncVersion}`}
              initialDoc={activeTab.content ?? ''}
              livePreview={livePreview}
              vimMode={vimMode}
              onChange={handleContentChange}
              onDropFiles={handleAttachFiles}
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
