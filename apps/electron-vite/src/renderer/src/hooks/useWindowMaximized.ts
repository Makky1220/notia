import { useEffect, useState } from 'react';

/**
 * メインウィンドウの最大化状態を購読する。
 * 初期値を main から取得し、以後の maximize / unmaximize イベントに追従する。
 */
export function useWindowMaximized(): boolean {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const controls = window.api?.windowControls;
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
  }, []);

  return isMaximized;
}
