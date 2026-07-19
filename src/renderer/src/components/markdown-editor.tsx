import { useCallback, useState } from 'react';

import Editor from './editor';
import Preview from './preview';

type ViewMode = 'editor' | 'split' | 'preview';

interface Props {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

const MarkdownEditor = ({ viewMode, onViewModeChange }: Props) => {
  const [doc, setDoc] = useState<string>('');
  const handleDocChange = useCallback((newDoc: string) => {
    setDoc(newDoc);
  }, []);

  return (
    <div className="flex h-full w-full flex-col bg-[#282c34] text-[#abb2bf]">
      <div
        className={`grid min-h-0 flex-1 ${viewMode === 'split' ? 'grid-cols-2' : 'grid-cols-1'}`}
      >
        {(viewMode === 'editor' || viewMode === 'split') && (
          <div className="h-full min-w-0 border-r border-[#1e222b]">
            <Editor initialDoc={doc} onChange={handleDocChange} />
          </div>
        )}

        {(viewMode === 'preview' || viewMode === 'split') && (
          <div className="h-full min-w-0 overflow-auto bg-[#282c34]">
            <div className="prose prose-invert max-w-none px-6 py-4">
              <Preview doc={doc} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MarkdownEditor;
