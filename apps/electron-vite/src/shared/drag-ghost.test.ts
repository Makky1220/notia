import { describe, expect, it } from 'vite-plus/test';

import {
  dragGhostHtml,
  GHOST_PLACEHOLDER_PNG,
  isPngDataUrl,
} from './drag-ghost';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('isPngDataUrl', () => {
  it('accepts PNG data URLs', () => {
    expect(isPngDataUrl(PNG)).toBe(true);
    expect(isPngDataUrl(GHOST_PLACEHOLDER_PNG)).toBe(true);
  });

  it('rejects other schemes, formats, and non-strings', () => {
    expect(isPngDataUrl('data:image/jpeg;base64,AAAA')).toBe(false);
    expect(isPngDataUrl('file:///etc/passwd')).toBe(false);
    expect(isPngDataUrl('data:image/png;base64,AAA" onload="x')).toBe(false);
    expect(isPngDataUrl(null)).toBe(false);
    expect(isPngDataUrl(42)).toBe(false);
  });
});

describe('dragGhostHtml', () => {
  it('renders the image full-bleed on a transparent background', () => {
    const html = dragGhostHtml(PNG);
    expect(html).toContain(
      '<img id="ghost" src="data:image/png;base64,iVBORw0KGgo=" alt="">',
    );
    expect(html).toContain('background:transparent');
    expect(html).toContain('#ghost{position:fixed;');
    expect(html).toContain('will-change:transform');
  });
});
