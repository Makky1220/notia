import { app, shell, BrowserWindow, ipcMain } from 'electron';
import { join } from 'path';

import { loadSettings, updateSettings } from './settings';
import type { AppSettings } from './settings';

const isDev = !app.isPackaged;

function createWindow(): void {
  const win = new BrowserWindow({
    title: 'Note App',
    width: 1200,
    height: 900,
    minWidth: 600,
    minHeight: 400,
    resizable: true,
    fullscreenable: false,
    show: false,
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset' as const }
      : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
    },
  });

  win.on('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url);
    return { action: 'deny' };
  });

  const rendererUrl = process.env['ELECTRON_RENDERER_URL'];
  if (isDev && rendererUrl) {
    void win.loadURL(rendererUrl);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

void app.whenReady().then(() => {
  app.setAppUserModelId('com.makky.note-app');

  ipcMain.handle('settings:read', () => loadSettings());
  ipcMain.handle('settings:update', (_event, partial: Partial<AppSettings>) =>
    updateSettings(partial),
  );

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});