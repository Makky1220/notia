import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

const { state, FakeWindow } = vi.hoisted(() => {
  class FakeWindow {
    options: Record<string, unknown>;
    destroyed = false;
    visible = false;
    positions: Array<[number, number]> = [];
    scripts: string[] = [];
    size: [number, number] = [0, 0];
    lastUrl = '';
    lastImage = '';
    finishLoad: (() => void) | null = null;
    closedHandler: (() => void) | null = null;

    setIgnoreMouseEvents = vi.fn();
    setAlwaysOnTop = vi.fn();
    setVisibleOnAllWorkspaces = vi.fn();
    setBounds = vi.fn();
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
        this.scripts.push(script);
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
    displays: [{ bounds: { x: 0, y: 0, width: 1440, height: 900 } }] as Array<{
      bounds: { x: number; y: number; width: number; height: number };
    }>,
  };

  return { state, FakeWindow };
});

vi.mock('electron', () => ({
  BrowserWindow: FakeWindow,
  screen: {
    getCursorScreenPoint: () => state.cursor,
    getAllDisplays: () => state.displays,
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
    state.displays = [{ bounds: { x: 0, y: 0, width: 1440, height: 900 } }];
  });

  afterEach(() => {
    disposeDragGhost();
    vi.useRealTimers();
  });

  it('prewarms one hidden, click-through, always-on-top overlay', () => {
    prewarmDragGhost();
    prewarmDragGhost();

    expect(state.windows).toHaveLength(1);
    const win = state.windows[0]!;
    expect(win.options).toMatchObject({
      x: 0,
      y: 0,
      width: 1440,
      height: 900,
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

  it('keeps the Dock icon by skipping the macOS process type transform', () => {
    prewarmDragGhost();
    expect(state.windows[0]!.setVisibleOnAllWorkspaces).toHaveBeenCalledWith(
      true,
      { visibleOnFullScreen: true, skipTransformProcessType: true },
    );
  });

  it('shows after the page loads and moves the ghost inside the overlay', () => {
    startDragGhost(options());
    const win = state.windows[0]!;

    expect(win.visible).toBe(false);
    win.finishLoad?.();

    expect(win.visible).toBe(true);
    expect(win.lastImage).toContain(PNG);
    expect(win.lastImage).toContain('img.style.width=240px');
    expect(win.lastImage).toContain('img.style.height=28px');
    expect(win.lastImage).toContain('translate3d(512px,312px,0)');
    expect(win.setPosition).not.toHaveBeenCalled();
    expect(win.setContentSize).not.toHaveBeenCalled();
  });

  it('follows the cursor by transforming the ghost element', () => {
    startDragGhost(options());
    const win = state.windows[0]!;
    win.finishLoad?.();
    const before = win.scripts.length;

    state.cursor = { x: 700, y: 420 };
    vi.advanceTimersByTime(16);

    expect(win.scripts.length).toBeGreaterThan(before);
    expect(win.scripts.at(-1)).toContain('translate3d(712px,432px,0)');
    expect(win.setPosition).not.toHaveBeenCalled();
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
    expect(win.lastImage).toContain('img.style.width=200px');
    expect(win.lastImage).toContain('img.style.height=24px');
    expect(win.lastImage).toContain('translate3d(22px,32px,0)');
  });

  it('covers every display and offsets the ghost by the overlay origin', () => {
    state.displays = [
      { bounds: { x: 0, y: 0, width: 1440, height: 900 } },
      { bounds: { x: -1920, y: 0, width: 1920, height: 1080 } },
    ];
    state.cursor = { x: -100, y: 50 };

    startDragGhost(options());
    const win = state.windows[0]!;
    win.finishLoad?.();

    expect(win.options).toMatchObject({
      x: -1920,
      y: 0,
      width: 3360,
      height: 1080,
    });
    expect(win.lastImage).toContain('translate3d(1832px,62px,0)');
  });

  it('resizes the overlay when the displays change before a drag', () => {
    prewarmDragGhost();
    const win = state.windows[0]!;
    win.finishLoad?.();

    state.displays = [{ bounds: { x: 100, y: 50, width: 800, height: 600 } }];
    state.cursor = { x: 150, y: 80 };
    startDragGhost(options());

    expect(win.setBounds).toHaveBeenCalledWith(
      { x: 100, y: 50, width: 800, height: 600 },
      false,
    );
    expect(win.lastImage).toContain('translate3d(62px,42px,0)');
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
    const moves = win.scripts.length;

    endDragGhost();
    expect(win.visible).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(win.scripts.length).toBe(moves);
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
