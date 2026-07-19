import { useCallback } from 'react';

import useCodeMirror from '#renderer/hooks/useCodeMirror';

interface Props {
  initialDoc: string;
  onChange: (doc: string) => void;
}

const Editor = ({ initialDoc, onChange }: Props) => {
  const handleChange = useCallback(
    (state: any) => onChange(state.doc.toString()),
    [onChange],
  );

  const { editor } = useCodeMirror({
    initialDoc: initialDoc,
    onChange: handleChange,
  });
  return <div className="h-full" ref={editor} />;
};

export default Editor;
