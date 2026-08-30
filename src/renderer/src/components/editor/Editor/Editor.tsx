import { useCallback, useEffect } from 'react';
import { type EditorView } from '@codemirror/view';

import useCodeMirror from '@/hooks/useCodeMirror';

interface Props {
  initialDoc: string;
  vimEnabled?: boolean;
  onChange: (doc: string) => void;
  onViewReady?: (view: EditorView) => void;
}

export const Editor = ({
  initialDoc,
  vimEnabled,
  onChange,
  onViewReady,
}: Props) => {
  const handleChange = useCallback(
    (state: any) => onChange(state.doc.toString()),
    [onChange],
  );

  const { editor, view } = useCodeMirror({
    initialDoc: initialDoc,
    vimEnabled,
    onChange: handleChange,
  });

  useEffect(() => {
    if (view && onViewReady) {
      onViewReady(view);
    }
  }, [view, onViewReady]);

  return <div className="h-full" ref={editor} />;
};
