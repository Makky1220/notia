import { app, BrowserWindow, ipcMain } from 'electron';
import { createRequire } from 'module';
import type { UpdateStatus } from '#shared/update-status';

const require = createRequire(import.meta.url);
const { autoUpdater } = require('electron-updater');

let updateStatus: UpdateStatus = { state: 'idle' };

/** main → renderer へアップデート状態をブロードキャストする。
 * 前回の状態（error や percent など）を持ち越さないようまるごと置き換える。 */
function broadcastStatus(status: UpdateStatus): void {
  updateStatus = status;
  for (const w of BrowserWindow.getAllWindows()) {
    w.webContents.send('update:status', updateStatus);
  }
}

/** アップデート確認を実行し、結果を updater:check の戻り値として返す。 */
async function checkForUpdates(): Promise<UpdateStatus> {
  try {
    broadcastStatus({ state: 'checking' });
    await autoUpdater.checkForUpdates();
    return updateStatus;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    broadcastStatus({ state: 'error', error: message });
    return { state: 'error', error: message };
  }
}

/** ダウンロード済みアップデートを適用して再起動する。 */
function installUpdate(): void {
  autoUpdater.quitAndInstall();
}

export function configureUpdater(): void {
  autoUpdater.logger = {
    info: (message: string) => console.log('[updater]', message),
    warn: (message: string) => console.warn('[updater]', message),
    error: (message: string) => console.error('[updater]', message),
  };

  // ---- IPC handlers (開発中も利用可能にするため return より前に登録) ----
  ipcMain.handle('updater:check', async () => {
    return checkForUpdates();
  });

  ipcMain.handle('updater:install', async () => {
    if (updateStatus.state !== 'downloaded') {
      return { ok: false, error: 'No update downloaded' };
    }
    installUpdate();
    return { ok: true };
  });

  ipcMain.handle('updater:status', async () => {
    return updateStatus;
  });

  ipcMain.handle('app:getVersion', async () => {
    return app.getVersion();
  });

  // パッケージ化されていない開発中は自動チェックを行わない
  // （app-update.yml が存在しないため毎回エラーになるのを防ぐ）。
  if (!app.isPackaged) {
    return;
  }

  // 起動時の自動チェック（数秒遅らせてウィンドウ描画を優先する）。
  setTimeout(() => {
    void checkForUpdates();
  }, 5000);

  autoUpdater.on('checking-for-update', () => {
    broadcastStatus({ state: 'checking' });
  });

  autoUpdater.on('update-available', (info) => {
    broadcastStatus({
      state: 'available',
      version: info.version,
      releaseNotes:
        typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined,
      releaseDate: info.releaseDate,
    });
  });

  autoUpdater.on('update-not-available', () => {
    broadcastStatus({ state: 'not-available' });
  });

  autoUpdater.on('download-progress', (progress) => {
    broadcastStatus({ state: 'downloading', percent: progress.percent });
  });

  autoUpdater.on('update-downloaded', (info) => {
    broadcastStatus({
      state: 'downloaded',
      version: info.version,
      releaseNotes:
        typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined,
      releaseDate: info.releaseDate,
    });
  });

  autoUpdater.on('error', (error) => {
    const message = error instanceof Error ? error.message : String(error);
    broadcastStatus({ state: 'error', error: message });
  });
}

export { updateStatus };
