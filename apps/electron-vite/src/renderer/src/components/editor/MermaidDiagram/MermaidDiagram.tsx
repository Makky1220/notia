import { useMemo, useState } from 'react';

import { render, PeleError } from 'pele';

const svgCache = new Map<string, string>();
const CACHE_LIMIT = 30;

let lastRenderedSvg = '';

interface Props {
  code: string;
}

export const MermaidDiagram = ({ code }: Props) => {
  const [error, setError] = useState('');

  const html = useMemo(() => {
    const cached = svgCache.get(code);
    if (cached) return cached;

    try {
      const fontFamily = getComputedStyle(document.documentElement).fontFamily;
      const { svg } = render(code, { fontFamily, fontSize: 18 });

      svgCache.set(code, svg);
      if (svgCache.size > CACHE_LIMIT) {
        const oldest = svgCache.keys().next().value;
        if (oldest !== undefined) svgCache.delete(oldest);
      }
      lastRenderedSvg = svg;
      setError('');
      return svg;
    } catch (err) {
      if (err instanceof PeleError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
      return lastRenderedSvg;
    }
  }, [code]);

  return (
    <div className="mermaid-wrap">
      {html ? (
        <>
          <div className="mermaid" dangerouslySetInnerHTML={{ __html: html }} />
          {error && (
            <div className="mermaid-stale">
              Mermaid syntax error - showing last valid diagram: {error}
            </div>
          )}
        </>
      ) : error ? (
        <pre className="mermaid-error">Mermaid error: {error}</pre>
      ) : null}
    </div>
  );
};
