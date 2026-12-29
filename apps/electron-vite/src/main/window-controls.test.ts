import { describe, expect, it, vi } from 'vite-plus/test';

import {
  toggleMaximize,
  wireMaximizeEvents,
  type MaximizeEventSource,
  type WindowControlTarget,
} from './window-controls';

function createFakeWindow(initiallyMaximized = false) {
  let maximized = initiallyMaximized;
  const listeners = new Map<string, Array<() => void>>();
  const spies = {
    minimize: vi.fn(),
    maximize: vi.fn(() => {
      maximized = true;
    }),
    unmaximize: vi.fn(() => {
      maximized = false;
    }),
    close: vi.fn(),
  };
  const target: WindowControlTarget & MaximizeEventSource = {
    ...spies,
    isMaximized: vi.fn(() => maximized),
    on: vi.fn((event: string, listener: () => void) => {
      const list = listeners.get(event) ?? [];
      list.push(listener);
      listeners.set(event, list);
    }),
  };
  const emit = (event: string) => {
    for (const listener of listeners.get(event) ?? []) listener();
  };
  return { target, emit, spies };
}

describe('toggleMaximize', () => {
  it('maximizes an unmaximized window and reports the new state', () => {
    const { target, spies } = createFakeWindow(false);
    expect(toggleMaximize(target)).toBe(true);
    expect(spies.maximize).toHaveBeenCalledTimes(1);
    expect(spies.unmaximize).not.toHaveBeenCalled();
  });

  it('restores a maximized window and reports the new state', () => {
    const { target, spies } = createFakeWindow(true);
    expect(toggleMaximize(target)).toBe(false);
    expect(spies.unmaximize).toHaveBeenCalledTimes(1);
    expect(spies.maximize).not.toHaveBeenCalled();
  });
});

describe('wireMaximizeEvents', () => {
  it('notifies the current maximize state on maximize and unmaximize', () => {
    const { target, emit, spies } = createFakeWindow(false);
    const notify = vi.fn();
    wireMaximizeEvents(target, notify);

    spies.maximize();
    emit('maximize');
    expect(notify).toHaveBeenLastCalledWith(true);

    spies.unmaximize();
    emit('unmaximize');
    expect(notify).toHaveBeenLastCalledWith(false);
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it('follows full-screen and resize events as fallbacks for the real maximize state', () => {
    const { target, emit, spies } = createFakeWindow(false);
    const notify = vi.fn();
    wireMaximizeEvents(target, notify);

    // maximize イベントが来なくても resize で同期する
    spies.maximize();
    emit('resize');
    expect(notify).toHaveBeenLastCalledWith(true);

    // 同じ状態の重複イベントは通知しない
    emit('resize');
    expect(notify).toHaveBeenCalledTimes(1);

    spies.unmaximize();
    emit('enter-full-screen');
    expect(notify).toHaveBeenLastCalledWith(false);

    spies.maximize();
    emit('leave-full-screen');
    expect(notify).toHaveBeenLastCalledWith(true);
    expect(notify).toHaveBeenCalledTimes(3);
  });
});
