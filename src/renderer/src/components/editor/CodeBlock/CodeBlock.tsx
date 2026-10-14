import { Highlighter } from 'react-codemirror-runmode';

import { resolveCodeLanguage } from '#renderer/lib/code-language';

import { editorHighlightStyle } from '../editor-theme';
import { MermaidDiagram } from '../MermaidDiagram';
import { LanguageBadge } from './LanguageBadge';

export const CodeBlock = ({ inline, className, children, ...props }: any) => {
  const match = /language-([\w+#.-]+)/.exec(className || '');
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

  if (lang === 'mermaid') {
    return <MermaidDiagram code={cleanCode} />;
  }

  const language = resolveCodeLanguage(lang);

  return (
    <div className="overflow-hidden">
      {lang ? (
        <div className="mb-3 flex items-center border-b border-app-border pb-2">
          {language ? <LanguageBadge language={language} /> : null}
        </div>
      ) : null}
      {lang ? (
        <Highlighter lang={lang} theme={editorHighlightStyle}>
          {cleanCode}
        </Highlighter>
      ) : (
        ''
      )}
    </div>
  );
};
