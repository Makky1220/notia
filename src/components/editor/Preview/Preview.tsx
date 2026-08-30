import { useState, useEffect } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import rehypeReact from 'rehype-react';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import 'katex/dist/katex.min.css';
import '../../../styles/preview.css';
import { CodeBlock } from '../CodeBlock';
import { KatexMath } from '../KatexMath';
import { rehypeKatex } from '@/lib/rehype-katex';
import { rehypeTaskCheckbox } from '@/lib/rehype-task-checkbox';
import remarkGemoji from 'remark-gemoji';
import { relativeToAbsolute, toAssetUrl } from '@/lib/asset-url';

interface Props {
  doc: string;
  notePath?: string | null;
  onCheckboxToggle?: (line: number, checked: boolean) => void;
}

export const Preview = ({ doc, notePath, onCheckboxToggle }: Props) => {
  const [content, setContent] = useState<React.ReactNode>(null);

  useEffect(() => {
    const processMarkdown = async () => {
      try {
        const file = await unified()
          .use(remarkParse)
          .use(remarkGfm)
          .use(remarkGemoji)
          .use(remarkRehype)
          .use(rehypeSanitize, {
            protocols: {
              cite: ['http', 'https'],
              href: ['http', 'https', 'irc', 'ircs', 'mailto', 'xmpp'],
              longDesc: ['http', 'https'],
              src: ['http', 'https', 'asset'],
            },
          })
          .use(rehypeKatex)
          .use(rehypeTaskCheckbox)
          .use(rehypeReact, {
            jsx: jsx,
            jsxs: jsxs,
            Fragment: Fragment,
            components: {
              img: (nodeProps: any) => {
                const src = nodeProps.src as string | undefined;
                let resolvedSrc = src;
                if (notePath && src && !src.startsWith('data:')) {
                  const abs = relativeToAbsolute(notePath, src);
                  resolvedSrc = toAssetUrl(abs);
                }
                return <img {...nodeProps} src={resolvedSrc} />;
              },
              code: (nodeProps: any) => {
                const isInline =
                  !nodeProps.className ||
                  !nodeProps.className.includes('language-');

                return <CodeBlock {...nodeProps} inline={isInline} />;
              },
              'katex-math': KatexMath,
              input: (nodeProps: any) => {
                if (nodeProps.type === 'checkbox') {
                  const line = Number(nodeProps['data-source-line']);
                  return (
                    <input
                      type="checkbox"
                      checked={nodeProps.checked}
                      readOnly
                      onClick={() => {
                        if (onCheckboxToggle && line) {
                          onCheckboxToggle(line, !nodeProps.checked);
                        }
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                  );
                }
                return <input {...nodeProps} />;
              },
            },
          })
          .process(doc);
        setContent(file.result as React.ReactNode);
      } catch (error) {
        console.error('not worked remark parse', error);
      }
    };
    processMarkdown();
  }, [doc, notePath, onCheckboxToggle]);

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
