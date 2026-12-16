import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

const { state, FakeWindow, setActivationPolicy } = vi.hoisted(() => {
  class FakeWindow {
    options: Record<string, unknown>;
    destroyed = false;
    visible = false;
    positions: Array<[number, number]> = [];
    size: [number, number] = [0, 0];
    lastUrl = '';
    lastImage = '';
    finishLoad: (() => void) | null = null;
    closedHandler: (() => void) | null = null;

    setIgnoreMouseEvents = vi.fn();
    setAlwaysOnTop = vi.fn();
    setVisibleOnAllWorkspaces = vi.fn();
    showInactive = vi.fn(() => {
      this.visible = true;
    });
    hide = vi.fn(() => {
      this.visible = false;
    });
    setContentSize = vi.fn((width: number, height: number) => {
      this.size = [width, height];
    });
    setPosition = vi.fn((x: number, y: number) => {
      this.positions.push([x, y]);
    });
    destroy = vi.fn(() => {
      this.destroyed = true;
    });
    isDestroyed = (): boolean => this.destroyed;
    isVisible = (): boolean => this.visible;

    webContents = {
      once: (event: string, callback: () => void): void => {
        if (event === 'did-finish-load') this.finishLoad = callback;
      },
      executeJavaScript: vi.fn((script: string) => {
        this.lastImage = script;
        return Promise.resolve();
      }),
    };

    loadURL = vi.fn((url: string) => {
      this.lastUrl = url;
      return Promise.resolve();
    });

    constructor(options: Record<string, unknown>) {
      this.options = options;
      state.windows.push(this);
    }

    on(event: string, callback: () => void): void {
      if (event === 'closed') this.closedHandler = callback;
    }
  }

  const state = {
    windows: [] as InstanceType<typeof FakeWindow>[],
    cursor: { x: 500, y: 300 },
  };

  const setActivationPolicy = vi.fn();

  return { state, FakeWindow, setActivationPolicy };
});

vi.mock('electron', () => ({
  app: { setActivationPolicy },
  BrowserWindow: FakeWindow,
  screen: {
    getCursorScreenPoint: () => state.cursor,
  },
}));

import {
  disposeDragGhost,
  endDragGhost,
  prewarmDragGhost,
  startDragGhost,
} from './drag-ghost';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

function options() {
  return {
    iconDataUrl: PNG,
    width: 240,
    height: 28,
  };
}

describe('drag ghost window', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.windows.length = 0;
    state.cursor = { x: 500, y: 300 };
    setActivationPolicy.mockClear();
  });

  afterEach(() => {
    disposeDragGhost();
    vi.useRealTimers();
  });

  it('prewarms one hidden, click-through, always-on-top window', () => {
    prewarmDragGhost();
    prewarmDragGhost();

    expect(state.windows).toHaveLength(1);
    const win = state.windows[0]!;
    expect(win.options).toMatchObject({
      width: 1,
      height: 1,
      frame: false,
      transparent: true,
      focusable: false,
      hasShadow: false,
      show: false,
    });
    expect(win.setIgnoreMouseEvents).toHaveBeenCalledWith(true, {
      forward: true,
    });
    expect(win.setAlwaysOnTop).toHaveBeenCalledWith(true, 'screen-saver');
    expect(win.showInactive).not.toHaveBeenCalled();
    expect(win.lastUrl.startsWith('data:text/html;charset=utf-8,')).toBe(true);
  });

  it('restores the regular activation policy on macOS so the Dock stays visible', () => {
    const original = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', {
      value: 'darwin',
      configurable: true,
    });
    try {
      prewarmDragGhost();
      expect(state.windows[0]!.setVisibleOnAllWorkspaces).toHaveBeenCalledWith(
        true,
        { visibleOnFullScreen: true },
      );
      expect(setActivationPolicy).toHaveBeenCalledWith('regular');
    } finally {
      if (original) Object.defineProperty(process, 'platform', original);
    }
  });

  it('shows after the page loads, offset from the cursor so it never covers it', () => {
    startDragGhost(options());
    const win = state.windows[0]!;

    expect(win.visible).toBe(false);
    win.finishLoad?.();

    expect(win.visible).toBe(true);
    expect(win.size).toEqual([240, 28]);
    expect(win.positions).toEqual([[512, 312]]);
    expect(win.lastImage).toContain(PNG);
  });

  it('follows the cursor while dragging', () => {
    startDragGhost(options());
    const win = state.windows[0]!;
    win.finishLoad?.();
    const before = win.positions.length;

    state.cursor = { x: 700, y: 420 };
    vi.advanceTimersByTime(16);

    expect(win.positions.length).toBeGreaterThan(before);
    expect(win.positions.at(-1)).toEqual([712, 432]);
  });

  it('reuses the same window for the next drag', () => {
    startDragGhost(options());
    const win = state.windows[0]!;
    win.finishLoad?.();
    endDragGhost();

    state.cursor = { x: 10, y: 20 };
    startDragGhost({
      ...options(),
      width: 200,
      height: 24,
    });

    expect(state.windows).toHaveLength(1);
    expect(win.visible).toBe(true);
    expect(win.size).toEqual([200, 24]);
    expect(win.positions.at(-1)).toEqual([22, 32]);
  });

  it('ignores invalid icons and sizes', () => {
    startDragGhost({ ...options(), iconDataUrl: 'file:///etc/passwd' });
    startDragGhost({ ...options(), width: 0 });
    expect(state.windows).toHaveLength(0);
  });

  it('hides the window and stops tracking on end', () => {
    startDragGhost(options());
    const win = state.windows[0]!;
    win.finishLoad?.();
    const moves = win.positions.length;

    endDragGhost();
    expect(win.visible).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(win.positions.length).toBe(moves);
    expect(win.destroyed).toBe(false);
  });

  it('hides itself when a drag is never ended', () => {
    startDragGhost(options());
    const win = state.windows[0]!;
    win.finishLoad?.();

    vi.advanceTimersByTime(60_000);
    expect(win.visible).toBe(false);
  });

  it('recreates the window after it was closed', () => {
    prewarmDragGhost();
    const first = state.windows[0]!;
    first.closedHandler?.();

    prewarmDragGhost();
    expect(state.windows).toHaveLength(2);
  });
});
