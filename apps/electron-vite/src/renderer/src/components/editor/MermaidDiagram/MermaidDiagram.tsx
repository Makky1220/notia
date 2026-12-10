import { useMemo } from 'react';

import { render, PeleError } from 'pele';

const svgCache = new Map<string, string>();
const CACHE_LIMIT = 30;
const renderState = { lastSvg: '' };

interface Props {
  code: string;
}

interface RenderedDiagram {
  html: string;
  error: string;
}

/** レンダー結果をキャッシュしつつ、失敗時は直前の有効な SVG を返す。 */
function renderDiagram(code: string): RenderedDiagram {
  const cached = svgCache.get(code);
  if (cached) return { html: cached, error: '' };

  try {
    const fontFamily = getComputedStyle(document.documentElement).fontFamily;
    const { svg } = render(code, { fontFamily, fontSize: 18 });

    svgCache.set(code, svg);
    if (svgCache.size > CACHE_LIMIT) {
      const oldest = svgCache.keys().next().value;
      if (oldest !== undefined) svgCache.delete(oldest);
    }
    renderState.lastSvg = svg;
    return { html: svg, error: '' };
  } catch (err) {
    const message =
      err instanceof PeleError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);
    return { html: renderState.lastSvg, error: message };
  }
}

export const MermaidDiagram = ({ code }: Props) => {
  const { html, error } = useMemo(() => renderDiagram(code), [code]);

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
