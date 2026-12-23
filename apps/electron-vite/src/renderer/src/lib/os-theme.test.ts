import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

import { getOsThemeId, observeOsTheme } from './os-theme';

type MockMatchMedia = ReturnType<typeof vi.fn> & {
  matches: boolean;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};

const mockMatchMedia = vi.fn() as unknown as MockMatchMedia;

beforeEach(() => {
  mockMatchMedia.mockReset();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).window = { matchMedia: mockMatchMedia };
});

afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).window;
  vi.restoreAllMocks();
});

describe('getOsThemeId', () => {
  it('OSがダークモードのとき default-dark を返す', () => {
    mockMatchMedia.mockReturnValue({ matches: true });
    expect(getOsThemeId()).toBe('default-dark');
  });

  it('OSがライトモードのとき default-light を返す', () => {
    mockMatchMedia.mockReturnValue({ matches: false });
    expect(getOsThemeId()).toBe('default-light');
  });

  it('window がundefinedのとき default-dark を返す', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    expect(getOsThemeId()).toBe('default-dark');
  });
});

describe('observeOsTheme', () => {
  it('matchMedia の change イベントにハンドラを登録し、解除できる', () => {
    const mediaQuery = {
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    mockMatchMedia.mockReturnValue(mediaQuery);

    const listener = vi.fn();
    const unsubscribe = observeOsTheme(listener);

    expect(mediaQuery.addEventListener).toHaveBeenCalledWith(
      'change',
      expect.any(Function),
    );

    // change イベントをシミュレート（ライトモードへ切替）
    const handler = mediaQuery.addEventListener.mock.calls[0][1] as () => void;
    mockMatchMedia.mockReturnValue({ matches: false });
    handler();
    expect(listener).toHaveBeenCalledWith('default-light');

    // 解除後は removeEventListener が呼ばれる
    unsubscribe();
    expect(mediaQuery.removeEventListener).toHaveBeenCalledWith(
      'change',
      handler,
    );
  });

  it('window がundefinedのときはノーオペレーション', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).window = undefined;
    const listener = vi.fn();
    const unsubscribe = observeOsTheme(listener);
    expect(unsubscribe).toBeInstanceOf(Function);
    expect(listener).not.toHaveBeenCalled();
  });
});
