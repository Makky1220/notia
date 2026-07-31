import { useMemo } from 'react';

interface Props {
  diffContent: string;
  filePath: string;
}

interface DiffLine {
  type: 'add' | 'del' | 'header' | 'context';
  content: string;
  oldLine?: number;
  newLine?: number;
}

const DiffView = ({ diffContent, filePath }: Props) => {
  const lines = useMemo(() => {
    const result: DiffLine[] = [];
    const diffLines = diffContent.split('\n');
    let oldLine = 0;
    let newLine = 0;

    for (const line of diffLines) {
      if (
        line.startsWith('diff --git') ||
        line.startsWith('index ') ||
        line.startsWith('---') ||
        line.startsWith('+++')
      ) {
        result.push({ type: 'header', content: line });
        continue;
      }
      if (line.startsWith('@@')) {
        const match = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        if (match) {
          oldLine = parseInt(match[1]) - 1;
          newLine = parseInt(match[2]) - 1;
        }
        result.push({ type: 'header', content: line });
        continue;
      }
      if (line.startsWith('+')) {
        newLine++;
        result.push({ type: 'add', content: line, newLine });
      } else if (line.startsWith('-')) {
        oldLine++;
        result.push({ type: 'del', content: line, oldLine });
      } else {
        oldLine++;
        newLine++;
        result.push({ type: 'context', content: line, oldLine, newLine });
      }
    }
    return result;
  }, [diffContent]);

  if (!diffContent) {
    return (
      <div className="flex h-full items-center justify-center bg-[#282c34] text-[#5c6370]">
        No changes
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-[#282c34]">
      <div className="flex shrink-0 items-center border-b border-[#1e222b] bg-[#21252b] px-4 py-2">
        <span className="text-sm font-medium text-[#cdd6f4]">{filePath}</span>
      </div>
      <div className="flex-1 overflow-auto font-mono text-[13px] leading-relaxed">
        {lines.map((line, i) => (
          <div
            key={i}
            className={`flex min-h-[22px] ${
              line.type === 'add'
                ? 'bg-green-900/30'
                : line.type === 'del'
                  ? 'bg-red-900/30'
                  : line.type === 'header'
                    ? 'bg-[#21252b]'
                    : ''
            }`}
          >
            <div className="flex w-16 shrink-0 select-none items-center justify-end gap-1 border-r border-[#1e222b] px-2 text-[#5c6370]">
              {line.type === 'add' && line.newLine != null && (
                <span className="text-green-500">{line.newLine}</span>
              )}
              {line.type === 'del' && line.oldLine != null && (
                <span className="text-red-500">{line.oldLine}</span>
              )}
              {line.type === 'context' && line.oldLine != null && (
                <span>{line.oldLine}</span>
              )}
              {line.type === 'header' && <span />}
            </div>
            <div className="flex w-16 shrink-0 select-none items-center justify-end gap-1 border-r border-[#1e222b] px-2 text-[#5c6370]">
              {line.type === 'add' && line.newLine != null && (
                <span className="text-green-500">{line.newLine}</span>
              )}
              {line.type === 'del' && line.oldLine != null && (
                <span className="text-red-500">{line.oldLine}</span>
              )}
              {line.type === 'context' && line.newLine != null && (
                <span>{line.newLine}</span>
              )}
              {line.type === 'header' && <span />}
            </div>
            <div
              className={`flex-1 whitespace-pre px-3 ${
                line.type === 'add'
                  ? 'text-green-400'
                  : line.type === 'del'
                    ? 'text-red-400'
                    : line.type === 'header'
                      ? 'text-[#5c6370]'
                      : 'text-[#abb2bf]'
              }`}
            >
              {line.content}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DiffView;
