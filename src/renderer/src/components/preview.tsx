import { useState, useEffect } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import rehypeReact from 'rehype-react';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import 'katex/dist/katex.min.css';
import '../styles/preview.css';
import CodeBlock from './highlighter';
import KatexMath from './katex';
import { rehypeKatex } from '#renderer/lib/rehype-katex';

interface Props {
  doc: string;
}

const Preview = (props: Props) => {
  const [content, setContent] = useState<React.ReactNode>(null);

  useEffect(() => {
    const processMarkdown = async () => {
      try {
        const file = await unified()
          .use(remarkParse)
          .use(remarkGfm)
          .use(remarkRehype)
          .use(rehypeSanitize)
          .use(rehypeKatex)
          .use(rehypeReact, {
            jsx: jsx,
            jsxs: jsxs,
            Fragment: Fragment,
            components: {
              code: (nodeProps: any) => {
                const isInline =
                  !nodeProps.className ||
                  !nodeProps.className.includes('language-');

                return <CodeBlock {...nodeProps} inline={isInline} />;
              },
              'katex-math': KatexMath,
            },
          })
          .process(props.doc);
        setContent(file.result as React.ReactNode);
      } catch (error) {
        console.error('not worked remark parse', error);
      }
    };
    processMarkdown();
  }, [props.doc]);

  return (
    <div
      style={{
        padding: 24,
        height: '100%',
        overflowY: 'auto',
      }}
      className="preview"
    >
      {content}
    </div>
  );
};

export default Preview;
