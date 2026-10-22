import { describe, expect, it } from 'vite-plus/test';

import {
  DEFAULT_GRAPH_SETTINGS,
  MAX_GRAVITY,
  MAX_LINK_DISTANCE,
  MIN_GRAVITY,
  MIN_LINK_DISTANCE,
  clampGraphSettings,
} from './graph-settings.ts';

describe('clampGraphSettings', () => {
  it('returns the defaults for an empty object', () => {
    expect(clampGraphSettings({})).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
  });

  it('returns the defaults for a non-object value', () => {
    const rejected: unknown[] = [null, undefined, 'nope', 42, true, []];
    for (const value of rejected) {
      expect(clampGraphSettings(value)).toEqual({
        linkDistance: 0.6,
        gravity: 2,
      });
    }
  });

  it('clamps values below the minimum', () => {
    expect(clampGraphSettings({ linkDistance: 0 }).linkDistance).toBe(
      MIN_LINK_DISTANCE,
    );
    expect(clampGraphSettings({ linkDistance: -10 }).linkDistance).toBe(
      MIN_LINK_DISTANCE,
    );
    expect(clampGraphSettings({ gravity: -1 }).gravity).toBe(MIN_GRAVITY);
  });

  it('clamps values above the maximum', () => {
    expect(clampGraphSettings({ linkDistance: 99 }).linkDistance).toBe(
      MAX_LINK_DISTANCE,
    );
    expect(clampGraphSettings({ gravity: 999 }).gravity).toBe(MAX_GRAVITY);
  });

  it('falls back to the defaults for non-numeric fields', () => {
    const rejected: unknown[] = ['abc', NaN, null, undefined, {}];
    for (const value of rejected) {
      expect(clampGraphSettings({ linkDistance: value }).linkDistance).toBe(
        DEFAULT_GRAPH_SETTINGS.linkDistance,
      );
      expect(clampGraphSettings({ gravity: value }).gravity).toBe(
        DEFAULT_GRAPH_SETTINGS.gravity,
      );
    }
  });

  it('snaps values to the nearest step', () => {
    expect(clampGraphSettings({ linkDistance: 0.63 }).linkDistance).toBe(0.65);
    expect(clampGraphSettings({ linkDistance: 0.62 }).linkDistance).toBe(0.6);
    expect(clampGraphSettings({ gravity: 2.04 }).gravity).toBe(2);
    expect(clampGraphSettings({ gravity: 2.06 }).gravity).toBe(2.1);
  });

  it('keeps the defaults free of floating point noise', () => {
    expect(DEFAULT_GRAPH_SETTINGS.linkDistance).toBe(0.6);
    expect(DEFAULT_GRAPH_SETTINGS.gravity).toBe(2);
    expect(clampGraphSettings(DEFAULT_GRAPH_SETTINGS)).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
  });

  it('does not mutate the defaults', () => {
    const clamped = clampGraphSettings({ linkDistance: 1.2, gravity: 5 });
    expect(DEFAULT_GRAPH_SETTINGS).toEqual({
      linkDistance: 0.6,
      gravity: 2,
    });
    expect(clamped).not.toBe(DEFAULT_GRAPH_SETTINGS);
  });
});
