import { useMemo } from 'react';
import katex from 'katex';

interface Props {
  tex: string;
  display: boolean;
}

const KatexMath = ({ tex, display }: Props) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return '';
    }
  }, [tex, display]);

  if (!html) return null;

  return (
    <span
      className={display ? 'katex-block' : undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export default KatexMath;
