import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

import { app } from 'electron';

/**
 * ドラッグ関連のイベントを userData 内の `drag-trace.log` に追記する。
 * ドロップが遅れる原因（ゴーストがドロップを吸っていないか等）を
 * 実機で確認するための一時的な計測用。
 */
export function traceDrag(event: string): void {
  try {
    const now = Date.now();
    appendFileSync(
      join(app.getPath('userData'), 'drag-trace.log'),
      `${new Date(now).toISOString()} +${now % 100000} ${event}\n`,
    );
  } catch {
    // 計測が失敗してもドラッグ自体は続ける。
  }
}
