/** カスタムウィンドウコントロールを表示するプラットフォームか。 */
export function supportsCustomWindowControls(
  platform: NodeJS.Platform,
): boolean {
  return platform !== 'darwin';
}

/** main / preload 間で共有するウィンドウコントロールの IPC チャンネル。 */
export const WINDOW_CONTROLS_CHANNELS = {
  minimize: 'window:minimize',
  toggleMaximize: 'window:toggle-maximize',
  close: 'window:close',
  isMaximized: 'window:is-maximized',
  maximizedChanged: 'window:maximized-changed',
} as const;

/** preload が renderer へ公開するウィンドウ操作 API。 */
export interface WindowControlsApi {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (maximized: boolean) => void) => () => void;
}
