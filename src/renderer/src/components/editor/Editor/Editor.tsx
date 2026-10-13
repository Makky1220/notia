import { useCallback, useEffect } from 'react';
import { type EditorView } from '@codemirror/view';

import useCodeMirror from '#renderer/hooks/useCodeMirror';
import '#renderer/styles/live-preview.css';

interface Props {
  initialDoc: string;
  onChange: (doc: string) => void;
  onViewReady?: (view: EditorView) => void;
  /** 編集中のマークダウンをインライン整形表示する。 */
  livePreview?: boolean;
}

export const Editor = ({
  initialDoc,
  onChange,
  onViewReady,
  livePreview = false,
}: Props) => {
  const handleChange = useCallback(
    (state: any) => onChange(state.doc.toString()),
    [onChange],
  );

  const { editor, view } = useCodeMirror({
    initialDoc: initialDoc,
    onChange: handleChange,
    livePreview,
  });

  useEffect(() => {
    if (view && onViewReady) {
      onViewReady(view);
    }
  }, [view, onViewReady]);

  return <div className="h-full" ref={editor} />;
};
