import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Tag as TagIcon, X } from 'lucide-react';
import { type EditorView } from '@codemirror/view';
import { type Note, type Tag, type ViewMode } from '#preload/index.d';
import { type AttachImageInput, type AttachImageResult } from '#shared/image';
import { tagColorHex, type TagColor } from '#shared/tag-meta';

/** Assigned tags come from the DB; the optional colour comes from the registry. */
type TagWithColor = Tag & { color?: TagColor | null };

import { Autosave } from '#renderer/lib/autosave';
import { attachInputForFile, insertImages } from '#renderer/lib/image-insert';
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
  activeNote: Note | null;
  content: string;
  viewMode: ViewMode;
  /** エディタペインで Markdown をインライン整形表示する。 */
  livePreview?: boolean;
  /** Vim キーバインドモードを有効化する。 */
  vimMode?: boolean;
  onContentChange: (content: string) => void;
  onSave: (noteId: string, content: string) => void;
  onRename: (noteId: string, newTitle: string) => void;
  onViewModeChange: (mode: ViewMode) => void;
  saveRequest?: number;
  /** 値が増えるたびにタイトル入力欄へフォーカスする（新規ノート作成時に使う）。 */
  titleFocusRequest?: number;
  onEditorViewReady?: (view: EditorView) => void;
  noteTags?: Tag[];
  allTags?: TagWithColor[];
  /** 入力されたタグ名を付与する（既存タグなら紐付け、新規名なら作成して付与）。 */
  onAddTag?: (name: string) => void;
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
  activeNote,
  content,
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
  const [newTagName, setNewTagName] = useState('');
  const [isTagInputFocused, setIsTagInputFocused] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const tagListboxId = useId();
  const lastSaveRequestRef = useRef(0);
  const lastTitleFocusRef = useRef(0);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  // 保存処理は最新の prop を参照する（Autosave 自体は 1 度だけ作る）。
  const [autosave] = useState(() => new Autosave(onSave));
  useEffect(() => {
    autosave.setSave(onSave);
  }, [autosave, onSave]);

  // ノート切替 effect から切り替え先の内容を参照するための最新値。
  const contentRef = useRef(content);
  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  useEffect(() => {
    setEditingTitle(activeNote?.title ?? '');
  }, [activeNote?.title]);

  const assignedTags = noteTags ?? NO_TAGS;
  /** 割り当て済みのタグは選択肢から外す（同じタグを二重に付けない）。 */
  const tagOptions = useMemo(() => {
    const assigned = new Set(assignedTags.map((t) => t.id));
    return (allTags ?? []).filter((t) => !assigned.has(t.id));
  }, [allTags, assignedTags]);

  const tagColorById = useMemo(
    () => new Map((allTags ?? []).map((tag) => [tag.id, tag.color])),
    [allTags],
  );

  // 選択肢から外れた値を保持したまま送信しないよう、現在の選択肢に限定する
  const tagSuggestions = useMemo(() => {
    const needle = newTagName.trim().toLowerCase();
    const matches =
      needle === ''
        ? tagOptions
        : tagOptions.filter((tag) => tag.name.toLowerCase().includes(needle));
    return matches.slice(0, 8);
  }, [tagOptions, newTagName]);

  const showTagSuggestions = isTagInputFocused && tagSuggestions.length > 0;
  const activeTagOptionId =
    showTagSuggestions &&
    activeSuggestionIndex >= 0 &&
    activeSuggestionIndex < tagSuggestions.length
      ? `${tagListboxId}-option-${activeSuggestionIndex}`
      : undefined;

  const submitTagName = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      if (trimmed === '' || !onAddTag) return;
      onAddTag(trimmed);
      setNewTagName('');
      setActiveSuggestionIndex(-1);
      // 入力欄にフォーカスは残るので、候補表示（isTagInputFocused）も保つ
    },
    [onAddTag],
  );

  const handleTagInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      // IME 変換確定の Enter では送信しない
      if (e.nativeEvent.isComposing) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (tagSuggestions.length === 0) return;
        setActiveSuggestionIndex(
          (index) => (index + 1) % tagSuggestions.length,
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (tagSuggestions.length === 0) return;
        setActiveSuggestionIndex((index) =>
          index <= 0 ? tagSuggestions.length - 1 : index - 1,
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const suggestion =
          activeSuggestionIndex >= 0 &&
          activeSuggestionIndex < tagSuggestions.length
            ? tagSuggestions[activeSuggestionIndex]
            : undefined;
        submitTagName(suggestion ? suggestion.name : newTagName);
      } else if (e.key === 'Escape') {
        // 他の Esc ショートカットまで伝播させない
        e.preventDefault();
        e.stopPropagation();
        setNewTagName('');
        setActiveSuggestionIndex(-1);
      }
    },
    [activeSuggestionIndex, newTagName, submitTagName, tagSuggestions],
  );

  // ノート切替時は入力途中のタグ名を破棄する
  useEffect(() => {
    setNewTagName('');
    setActiveSuggestionIndex(-1);
    setIsTagInputFocused(false);
  }, [activeNote?.id]);

  useEffect(() => {
    return () => autosave.dispose();
  }, [autosave]);

  const handleContentChange = useCallback(
    (content: string) => {
      if (!activeNote) return;
      onContentChange(content);
    },
    [activeNote, onContentChange],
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
    if (!activeNote) return;
    if (editingTitle.trim() && editingTitle !== activeNote.title) {
      onRename(activeNote.id, editingTitle.trim());
    } else {
      setEditingTitle(activeNote.title);
    }
  }, [activeNote, editingTitle, onRename]);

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

  // ノート切替時: 旧ノートの保留分をフラッシュし、切り替え先の内容を
  // 保存基準として記録する（読み込んだだけの内容は書き込まない）。
  useEffect(() => {
    const noteId = activeNote?.id ?? null;
    if (!noteId) {
      autosave.flush();
      return;
    }
    autosave.switchTo(noteId, contentRef.current);
  }, [activeNote?.id, autosave]);

  // 内容変更時は最新分だけをデバウンス保存する。打鍵ごとに直前の内容を
  // 書き込むとファイル監視のエコーで開いているノートが巻き戻るため、
  // 保留分の即時フラッシュはしない。
  useEffect(() => {
    const noteId = activeNote?.id;
    if (!noteId) return;
    autosave.schedule(noteId, content);
  }, [activeNote?.id, content, autosave]);

  useEffect(() => {
    if (!saveRequest || saveRequest === lastSaveRequestRef.current) return;
    lastSaveRequestRef.current = saveRequest;
    const noteId = activeNote?.id;
    if (!noteId) return;
    autosave.saveNow(noteId, contentRef.current);
  }, [saveRequest, activeNote?.id, autosave]);

  // 新規ノート作成時はタイトル入力欄にカーソルを置く（無題ノートのまま命名できるようにする）
  useEffect(() => {
    if (!titleFocusRequest || titleFocusRequest === lastTitleFocusRef.current)
      return;
    // まだノートが切り替わっていない（入力欄 unmount 中）なら要求を消費せず待つ
    const input = titleInputRef.current;
    if (!input) return;
    lastTitleFocusRef.current = titleFocusRequest;
    input.focus();
  }, [titleFocusRequest, activeNote?.id]);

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

  if (!activeNote) {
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
      {(assignedTags.length > 0 || onAddTag) && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-app-border bg-app-bg px-4 py-1.5">
          {assignedTags.map((tag) => {
            const hex = tagColorHex(tagColorById.get(tag.id));
            return (
              <span
                key={tag.id}
                className="flex max-w-[12rem] items-center gap-1 rounded-full border border-app-border bg-app-surface px-2 py-0.5 text-xs text-app-text-secondary"
              >
                {hex === null ? (
                  <TagIcon size={11} className="shrink-0 text-app-accent" />
                ) : (
                  <span
                    aria-hidden
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: hex }}
                  />
                )}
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
            );
          })}

          {onAddTag && (
            <div className="relative">
              <input
                type="text"
                role="combobox"
                aria-label="Add tag"
                aria-autocomplete="list"
                aria-expanded={showTagSuggestions}
                aria-controls={showTagSuggestions ? tagListboxId : undefined}
                aria-activedescendant={activeTagOptionId}
                value={newTagName}
                onChange={(e) => {
                  setNewTagName(e.target.value);
                  setActiveSuggestionIndex(-1);
                  setIsTagInputFocused(true);
                }}
                onFocus={() => setIsTagInputFocused(true)}
                onBlur={() => setIsTagInputFocused(false)}
                onKeyDown={handleTagInputKeyDown}
                placeholder="Add tag…"
                className="h-6 w-28 rounded border border-transparent bg-transparent px-1 text-xs text-app-text-primary placeholder:text-app-text-muted outline-none hover:border-app-border focus:border-app-accent focus:bg-app-surface"
              />
              {showTagSuggestions && (
                <div
                  id={tagListboxId}
                  role="listbox"
                  aria-label="Tag suggestions"
                  className="absolute top-full left-0 z-20 mt-1 max-h-48 w-48 overflow-y-auto rounded-md border border-app-border bg-app-surface p-1 shadow-lg"
                >
                  {tagSuggestions.map((tag, index) => {
                    const hex = tagColorHex(tag.color);
                    const active = index === activeSuggestionIndex;
                    return (
                      <button
                        key={tag.id}
                        id={`${tagListboxId}-option-${index}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        tabIndex={-1}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActiveSuggestionIndex(index)}
                        onClick={() => submitTagName(tag.name)}
                        className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs ${
                          active
                            ? 'bg-app-hover text-app-text-primary'
                            : 'text-app-text-secondary hover:bg-app-hover hover:text-app-text-primary'
                        }`}
                      >
                        {hex === null ? (
                          <TagIcon
                            size={10}
                            className="shrink-0 text-app-accent"
                          />
                        ) : (
                          <span
                            aria-hidden
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: hex }}
                          />
                        )}
                        <span className="truncate">{tag.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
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
              key={`${activeNote.id}`}
              initialDoc={content}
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
              <Preview doc={content} onCheckboxToggle={handleCheckboxToggle} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
