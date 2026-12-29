/**
 * カスタムウィンドウコントロール（Windows / Linux）の純ロジック。
 *
 * メインウィンドウは `titleBarStyle: 'hidden'` なので、macOS は traffic light、
 * Windows / Linux は renderer 側のボタンから操作する。ここでは electron に
 * 依存しない形で対象ウィンドウの操作と最大化状態の通知を扱う。
 */

/** ウィンドウ操作に必要な最小サーフェス。 */
export interface WindowControlTarget {
  minimize(): void;
  maximize(): void;
  unmaximize(): void;
  isMaximized(): boolean;
  close(): void;
}

/** 最大化状態が変わり得るウィンドウイベント。 */
export type WindowStateEvent =
  | 'maximize'
  | 'unmaximize'
  | 'enter-full-screen'
  | 'leave-full-screen'
  | 'resize';

/** 最大化状態の変化を購読するための最小サーフェス。 */
export interface MaximizeEventSource {
  on(event: WindowStateEvent, listener: () => void): unknown;
}

/**
 * Linux のウィンドウマネージャーは maximize / unmaximize を確実に発火しない
 * ことがあるため、フルスクリーン遷移と resize も監視して状態を同期する。
 */
const WINDOW_STATE_EVENTS: readonly WindowStateEvent[] = [
  'maximize',
  'unmaximize',
  'enter-full-screen',
  'leave-full-screen',
  'resize',
];

/** 最大化/復元を切り替え、切り替え後の状態を返す。 */
export function toggleMaximize(target: WindowControlTarget): boolean {
  const next = !target.isMaximized();
  if (next) target.maximize();
  else target.unmaximize();
  return next;
}

/** ウィンドウ状態イベントを renderer への最大化状態通知へ橋渡しする。 */
export function wireMaximizeEvents(
  win: MaximizeEventSource & Pick<WindowControlTarget, 'isMaximized'>,
  notify: (maximized: boolean) => void,
): void {
  let lastReported = win.isMaximized();
  const emit = () => {
    const maximized = win.isMaximized();
    if (maximized === lastReported) return;
    lastReported = maximized;
    notify(maximized);
  };
  for (const event of WINDOW_STATE_EVENTS) win.on(event, emit);
}
