/**
 * カスタムウィンドウコントロール（Windows / Linux）の純ロジック。
 *
 * メインウィンドウは `titleBarStyle: 'hidden'` なので、macOS は traffic light、
 * Windows / Linux は renderer 側のボタンから操作する。ここでは electron に
 * 依存しない形で対象ウィンドウの操作と最大化状態の通知を扱う。
 */

/** カスタムウィンドウコントロールを表示するプラットフォームか。 */
export function supportsCustomWindowControls(
  platform: NodeJS.Platform,
): boolean {
  return platform !== 'darwin';
}

/** ウィンドウ操作に必要な最小サーフェス。 */
export interface WindowControlTarget {
  minimize(): void;
  maximize(): void;
  unmaximize(): void;
  isMaximized(): boolean;
  close(): void;
}

/** 最大化状態の変化を購読するための最小サーフェス。 */
export interface MaximizeEventSource {
  on(event: 'maximize' | 'unmaximize', listener: () => void): unknown;
}

/** 最大化/復元を切り替え、切り替え後の状態を返す。 */
export function toggleMaximize(target: WindowControlTarget): boolean {
  const next = !target.isMaximized();
  if (next) target.maximize();
  else target.unmaximize();
  return next;
}

/** 最大化/復元イベントを renderer への通知へ橋渡しする。 */
export function wireMaximizeEvents(
  win: MaximizeEventSource & Pick<WindowControlTarget, 'isMaximized'>,
  notify: (maximized: boolean) => void,
): void {
  const emit = () => notify(win.isMaximized());
  win.on('maximize', emit);
  win.on('unmaximize', emit);
}
