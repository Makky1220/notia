import { useCallback, useEffect } from 'react';
import { type EditorView } from '@codemirror/view';

import useCodeMirror from '#renderer/hooks/useCodeMirror';

interface Props {
  initialDoc: string;
  onChange: (doc: string) => void;
  onViewReady?: (view: EditorView) => void;
}

const Editor = ({ initialDoc, onChange, onViewReady }: Props) => {
  const handleChange = useCallback(
    (state: any) => onChange(state.doc.toString()),
    [onChange],
  );

  const { editor, view } = useCodeMirror({
    initialDoc: initialDoc,
    onChange: handleChange,
  });

  useEffect(() => {
    if (view && onViewReady) {
      onViewReady(view);
    }
  }, [view, onViewReady]);

  return <div className="h-full" ref={editor} />;
};

export default Editor;
