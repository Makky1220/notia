import { useCallback, useEffect, useState } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import rehypeReact from 'rehype-react';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import 'katex/dist/katex.min.css';
import '../../../styles/preview.css';
import { toAssetUrl } from '#renderer/lib/asset-url';
import { CodeBlock } from '../CodeBlock';
import { ImageViewer } from '../ImageViewer';
import { KatexMath } from '../KatexMath';
import { rehypeKatex } from '#renderer/lib/rehype-katex';
import { rehypeTaskCheckbox } from '#renderer/lib/rehype-task-checkbox';
import remarkGemoji from 'remark-gemoji';

interface Props {
  doc: string;
  onCheckboxToggle?: (line: number, checked: boolean) => void;
}

interface MarkdownImageProps {
  src: string;
  alt: string;
  title?: string;
  onOpen: () => void;
}

/**
 * Preview image with a keyboard-accessible click target.
 *
 * On load failure the `<img>` stays mounted (hidden) so the source remains
 * inspectable, and a status span reports that the image is unavailable.
 */
const MarkdownImage = ({ src, alt, title, onOpen }: MarkdownImageProps) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // src が変われば失敗状態は自動的に解除される（effect でのリセット不要）。
  const failed = failedSrc === src;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLImageElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onOpen();
  };

  return (
    <>
      <img
        className="preview-image"
        src={src}
        alt={alt}
        title={title}
        loading="lazy"
        role="button"
        tabIndex={0}
        aria-label={`Open image: ${alt || 'image'}`}
        style={failed ? { display: 'none' } : undefined}
        onClick={onOpen}
        onError={() => setFailedSrc(src)}
        onKeyDown={handleKeyDown}
      />
      {failed && (
        <span className="preview-image-error" role="status">
          {alt || 'Image unavailable'}
        </span>
      )}
    </>
  );
};

export const Preview = ({ doc, onCheckboxToggle }: Props) => {
  const [content, setContent] = useState<React.ReactNode>(null);
  const [viewer, setViewer] = useState<{ src: string; alt: string } | null>(
    null,
  );

  const openViewer = useCallback((src: string, alt: string) => {
    setViewer({ src, alt });
  }, []);

  const closeViewer = useCallback(() => {
    setViewer(null);
  }, []);

  useEffect(() => {
    const processMarkdown = async () => {
      try {
        const file = await unified()
          .use(remarkParse)
          .use(remarkGfm)
          .use(remarkGemoji)
          .use(remarkRehype)
          .use(rehypeSanitize)
          .use(rehypeKatex)
          .use(rehypeTaskCheckbox)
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
              img: (nodeProps: any) => {
                const { src, alt, title } = nodeProps;
                if (typeof src !== 'string') return null;

                const resolved = toAssetUrl(src);
                const altText = typeof alt === 'string' ? alt : '';
                return (
                  <MarkdownImage
                    src={resolved}
                    alt={altText}
                    title={typeof title === 'string' ? title : undefined}
                    onOpen={() => openViewer(resolved, altText)}
                  />
                );
              },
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
    void processMarkdown();
  }, [doc, onCheckboxToggle, openViewer]);

  return (
    <>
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
      {viewer && (
        <ImageViewer src={viewer.src} alt={viewer.alt} onClose={closeViewer} />
      )}
    </>
  );
};
