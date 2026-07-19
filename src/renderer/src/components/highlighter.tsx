import { oneDarkHighlightStyle } from '@codemirror/theme-one-dark';
import { Highlighter } from 'react-codemirror-runmode';

const CodeBlock = ({ inline, className, children, ...props }: any) => {
  const match = /language-(\w+)/.exec(className || '');
  const lang = match ? match[1] : '';

  const getCodeString = (nodes: any): string => {
    if (typeof nodes === 'string') return nodes;
    if (Array.isArray(nodes)) return nodes.map(getCodeString).join('');
    if (
      nodes &&
      typeof nodes === 'object' &&
      nodes.props &&
      nodes.props.children
    ) {
      return getCodeString(nodes.props.children);
    }
    return '';
  };

  const cleanCode = getCodeString(children).replace(/\n$/, '');

  if (inline) {
    return (
      <code className={className} {...props}>
        {cleanCode}
      </code>
    );
  }

  if (!cleanCode) return '';

  return (
    <div className="overflow-hidden">
      {lang ? (
        <Highlighter lang={lang} theme={oneDarkHighlightStyle}>
          {cleanCode}
        </Highlighter>
      ) : (
        ''
      )}
    </div>
  );
};

export default CodeBlock;
