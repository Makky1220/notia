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
    void controls.isMaximized().then((value) => {
      if (!cancelled) setIsMaximized(value);
    });
    const unsubscribe = controls.onMaximizedChange(setIsMaximized);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return isMaximized;
}
