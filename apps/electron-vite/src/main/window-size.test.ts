import { describe, expect, it } from 'vite-plus/test';

import {
  MAX_WINDOW_SIZE,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  normalizeWindowSize,
} from './window-size';

describe('normalizeWindowSize', () => {
  it('rounds valid sizes to integers', () => {
    expect(normalizeWindowSize(800.4, 600.6)).toEqual({
      width: 800,
      height: 601,
    });
  });

  it('rejects non-numeric and non-finite input', () => {
    expect(normalizeWindowSize('800', 600)).toBeNull();
    expect(normalizeWindowSize(800, undefined)).toBeNull();
    expect(normalizeWindowSize(Number.NaN, 600)).toBeNull();
    expect(normalizeWindowSize(800, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('clamps values into the supported range', () => {
    expect(normalizeWindowSize(10, 10)).toEqual({
      width: MIN_WINDOW_WIDTH,
      height: MIN_WINDOW_HEIGHT,
    });
    expect(normalizeWindowSize(99999, 99999)).toEqual({
      width: MAX_WINDOW_SIZE,
      height: MAX_WINDOW_SIZE,
    });
  });
});
