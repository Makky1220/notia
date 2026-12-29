import { useEffect, useState } from 'react';

import type { WindowControlsApi } from '#shared/window-controls';

/**
 * メインウィンドウの最大化状態を購読する。
 * 初期値を main から取得し、以後の maximize / unmaximize イベントに追従する。
 * `controls` はテスト用の差し替え口で、通常は `window.api.windowControls` を使う。
 */
export function useWindowMaximized(
  controls: WindowControlsApi | undefined = window.api?.windowControls,
): boolean {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!controls) return;
    let cancelled = false;
    let receivedEvent = false;
    // 先に購読して取りこぼしを防ぐ。購読後にイベントを受けたら、
    // 遅れて返ってきた初期値で新しい状態を上書きしない。
    const unsubscribe = controls.onMaximizedChange((value) => {
      receivedEvent = true;
      setIsMaximized(value);
    });
    void controls.isMaximized().then((value) => {
      if (!cancelled && !receivedEvent) setIsMaximized(value);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [controls]);

  return isMaximized;
}
