import { describe, expect, it, vi } from 'vite-plus/test';

import {
  applyWindowBackdrop,
  backdropForPlatform,
  FALLBACK_BACKGROUND,
  TRANSPARENT_BACKGROUND,
  VIBRANCY_TYPE,
} from './window-backdrop';

describe('backdropForPlatform', () => {
  it('enables under-window vibrancy on macOS only when enabled', () => {
    expect(backdropForPlatform('darwin', true)).toEqual({
      vibrancy: VIBRANCY_TYPE,
      backgroundMaterial: 'none',
      visualEffectState: 'active',
      supported: true,
    });
    expect(backdropForPlatform('darwin', false)).toEqual({
      vibrancy: null,
      backgroundMaterial: 'none',
      visualEffectState: 'active',
      supported: true,
    });
  });

  it('enables acrylic on Windows only when enabled', () => {
    expect(backdropForPlatform('win32', true)).toEqual({
      vibrancy: null,
      backgroundMaterial: 'acrylic',
      visualEffectState: 'active',
      supported: true,
    });
    expect(backdropForPlatform('win32', false)).toEqual({
      vibrancy: null,
      backgroundMaterial: 'none',
      visualEffectState: 'active',
      supported: true,
    });
  });

  it('reports unsupported and no-ops on other platforms', () => {
    const backdrop = backdropForPlatform('linux', true);
    expect(backdrop.supported).toBe(false);
    expect(backdrop.vibrancy).toBeNull();
    expect(backdrop.backgroundMaterial).toBe('none');
  });
});

describe('applyWindowBackdrop', () => {
  const fakeWin = () => ({
    setVibrancy: vi.fn(),
    setBackgroundMaterial: vi.fn(),
    setBackgroundColor: vi.fn(),
  });

  it('enables vibrancy and a transparent background on macOS', () => {
    const win = fakeWin();
    applyWindowBackdrop(win, 'darwin', true);
    expect(win.setVibrancy).toHaveBeenCalledWith(VIBRANCY_TYPE);
    expect(win.setBackgroundColor).toHaveBeenCalledWith(TRANSPARENT_BACKGROUND);
    expect(win.setBackgroundMaterial).not.toHaveBeenCalled();
  });

  it('removes vibrancy and restores the fallback on macOS when disabled', () => {
    const win = fakeWin();
    applyWindowBackdrop(win, 'darwin', false);
    expect(win.setVibrancy).toHaveBeenCalledWith(null);
    expect(win.setBackgroundColor).toHaveBeenCalledWith(FALLBACK_BACKGROUND);
  });

  it('enables acrylic and a transparent background on Windows', () => {
    const win = fakeWin();
    applyWindowBackdrop(win, 'win32', true);
    expect(win.setBackgroundMaterial).toHaveBeenCalledWith('acrylic');
    expect(win.setBackgroundColor).toHaveBeenCalledWith(TRANSPARENT_BACKGROUND);
    expect(win.setVibrancy).not.toHaveBeenCalled();
  });

  it('disables acrylic and restores the fallback on Windows', () => {
    const win = fakeWin();
    applyWindowBackdrop(win, 'win32', false);
    expect(win.setBackgroundMaterial).toHaveBeenCalledWith('none');
    expect(win.setBackgroundColor).toHaveBeenCalledWith(FALLBACK_BACKGROUND);
  });

  it('does nothing on unsupported platforms', () => {
    const win = fakeWin();
    applyWindowBackdrop(win, 'linux', true);
    expect(win.setVibrancy).not.toHaveBeenCalled();
    expect(win.setBackgroundMaterial).not.toHaveBeenCalled();
    expect(win.setBackgroundColor).not.toHaveBeenCalled();
  });
});
