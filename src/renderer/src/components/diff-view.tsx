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
      <div className="flex h-full items-center justify-center bg-app-bg text-app-text-muted">
        No changes
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-app-bg">
      <div className="flex shrink-0 items-center border-b border-app-border bg-app-surface-hover px-4 py-2">
        <span className="text-sm font-medium text-app-text-primary">
          {filePath}
        </span>
      </div>
      <div className="flex-1 overflow-auto font-mono text-[13px] leading-relaxed">
        {lines.map((line, i) => (
          <div
            key={i}
            className={`flex min-h-[22px] ${
              line.type === 'add'
                ? 'bg-app-diff-add-bg'
                : line.type === 'del'
                  ? 'bg-app-diff-del-bg'
                  : line.type === 'header'
                    ? 'bg-app-surface-hover'
                    : ''
            }`}
          >
            <div className="flex w-16 shrink-0 select-none items-center justify-end gap-1 border-r border-app-border px-2 text-app-text-muted">
              {line.type === 'add' && line.newLine != null && (
                <span className="text-app-success">{line.newLine}</span>
              )}
              {line.type === 'del' && line.oldLine != null && (
                <span className="text-app-danger">{line.oldLine}</span>
              )}
              {line.type === 'context' && line.oldLine != null && (
                <span>{line.oldLine}</span>
              )}
              {line.type === 'header' && <span />}
            </div>
            <div className="flex w-16 shrink-0 select-none items-center justify-end gap-1 border-r border-app-border px-2 text-app-text-muted">
              {line.type === 'add' && line.newLine != null && (
                <span className="text-app-success">{line.newLine}</span>
              )}
              {line.type === 'del' && line.oldLine != null && (
                <span className="text-app-danger">{line.oldLine}</span>
              )}
              {line.type === 'context' && line.newLine != null && (
                <span>{line.newLine}</span>
              )}
              {line.type === 'header' && <span />}
            </div>
            <div
              className={`flex-1 whitespace-pre px-3 ${
                line.type === 'add'
                  ? 'text-app-success'
                  : line.type === 'del'
                    ? 'text-app-danger'
                    : line.type === 'header'
                      ? 'text-app-text-muted'
                      : 'text-app-text-secondary'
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
