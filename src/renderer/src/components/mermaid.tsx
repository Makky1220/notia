import { useEffect, useId, useRef, useState } from 'react';

const LIGHT_THEMES = new Set(['light', 'kanagawa-lotus']);

const svgCache = new Map<string, string>();
const CACHE_LIMIT = 30;

let lastRenderedSvg = '';

function pickMermaidTheme(): 'dark' | 'neutral' {
  const theme = document.documentElement.dataset.theme;
  return theme && LIGHT_THEMES.has(theme) ? 'neutral' : 'dark';
}

interface Props {
  code: string;
}

const MermaidDiagram = ({ code }: Props) => {
  const [html, setHtml] = useState(() => svgCache.get(code) || lastRenderedSvg);
  const [error, setError] = useState('');
  const instanceId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const versionRef = useRef(0);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const { default: mermaid } = await import('mermaid');
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: pickMermaidTheme(),
          themeVariables: {
            fontSize: '18px',
          },
        });
        const id = `mermaid-${instanceId}-${versionRef.current++}`;
        const { svg } = await mermaid.render(id, code);
        if (!cancelled) {
          svgCache.set(code, svg);
          if (svgCache.size > CACHE_LIMIT) {
            const oldest = svgCache.keys().next().value;
            if (oldest !== undefined) svgCache.delete(oldest);
          }
          lastRenderedSvg = svg;
          setHtml(svg);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [code, instanceId]);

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

export default MermaidDiagram;
