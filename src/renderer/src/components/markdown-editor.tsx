import { useCallback, useEffect, useRef, useState } from 'react';
import { type EditorView } from '@codemirror/view';

import Editor from './editor';
import MarkdownToolBar from './markdown-toolbar';
import Preview from './preview';

type ViewMode = 'editor' | 'split' | 'preview';

interface Props {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  noteTitle: string;
  content: string;
  onContentChange: (content: string) => void;
  onSave: (content: string) => void;
  onRename: (newTitle: string) => void;
}

const MarkdownEditor = ({
  viewMode,
  onViewModeChange: _onViewModeChange,
  noteTitle,
  content,
  onContentChange,
  onSave,
  onRename,
}: Props) => {
  const [title, setTitle] = useState<string>(noteTitle);
  const [editorView, setEditorView] = useState<EditorView | undefined>(undefined);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedContentRef = useRef<string>(content);

  useEffect(() => {
    setTitle(noteTitle);
  }, [noteTitle]);

  const handleTitleBlur = useCallback(() => {
    if (title.trim() && title !== noteTitle) {
      onRename(title.trim());
    } else {
      setTitle(noteTitle);
    }
  }, [title, noteTitle, onRename]);

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        (e.target as HTMLInputElement).blur();
      }
    },
    [],
  );

  useEffect(() => {
    if (content === lastSavedContentRef.current) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      onSave(content);
      lastSavedContentRef.current = content;
    }, 500);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [content, onSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  if (!noteTitle) {
    return (
      <div className="flex h-full items-center justify-center bg-[#282c34] text-[#5c6370]">
        Please select a note
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#282c34] text-[#abb2bf]">
      <div className="flex shrink-0 items-center border-b border-[#1e222b] bg-[#21252b] px-4 py-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          onKeyDown={handleTitleKeyDown}
          className="flex-1 bg-transparent text-lg font-semibold text-[#cdd6f4] outline-none placeholder:text-[#5c6370] focus:ring-0"
          placeholder="Note title"
        />
      </div>

      <MarkdownToolBar editorView={editorView} />

      <div
        className={`grid min-h-0 flex-1 ${viewMode === 'split' ? 'grid-cols-2' : 'grid-cols-1'}`}
      >
        {(viewMode === 'editor' || viewMode === 'split') && (
          <div className="h-full min-w-0 border-r border-[#1e222b]">
            <Editor
              initialDoc={content}
              onChange={onContentChange}
              onViewReady={setEditorView}
            />
          </div>
        )}

        {(viewMode === 'preview' || viewMode === 'split') && (
          <div className="h-full min-w-0 overflow-auto bg-[#282c34]">
            <div className="prose prose-invert max-w-none px-6 py-4">
              <Preview doc={content} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MarkdownEditor;
