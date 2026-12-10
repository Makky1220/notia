/**
 * IPC から渡されるウィンドウサイズの検証・正規化。
 *
 * `BrowserWindow.setSize()` は整数以外の値で例外を投げるため、renderer から
 * 届いた信頼できない入力をここで丸める。Electron に依存しない純ロジックにして
 * 単体テストから呼べるようにしている。
 */

export const MIN_WINDOW_WIDTH = 400;
export const MIN_WINDOW_HEIGHT = 300;
export const MAX_WINDOW_SIZE = 10000;

export interface WindowSize {
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 妥当なサイズなら整数に丸めて返す。数値でない・有限でない場合は `null`。 */
export function normalizeWindowSize(
  width: unknown,
  height: unknown,
): WindowSize | null {
  if (typeof width !== 'number' || typeof height !== 'number') return null;
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  return {
    width: clamp(Math.round(width), MIN_WINDOW_WIDTH, MAX_WINDOW_SIZE),
    height: clamp(Math.round(height), MIN_WINDOW_HEIGHT, MAX_WINDOW_SIZE),
  };
}
