import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { DEFAULT_SETTINGS, loadSettings, updateSettings } from './settings';
import { initDb, getClient, getSyncStatus, syncNow } from './db/client';
import { runMigrations } from './db/migrate';
import { importFilesFromFolder } from './db/importer';
import {
  createFolder,
  createNote,
  createDailyNote,
  deleteFolder,
  deleteNote,
  listDailyNotes,
  readNoteContent,
  readTree,
  renameFolder,
  renameNote,
  saveNoteContent,
} from './db/repo';

function dailySeed(dateStr: string): string {
  return `# ${dateStr}\n\n`;
}

function createWindow(): void {
  // app settings
  ipcMain.handle('read-settings', async () => {
    return await loadSettings();
  });

  ipcMain.handle('update-settings', async (_, partial: unknown) => {
    const next = await updateSettings(partial);
    const raw = (
      typeof partial === 'object' && partial !== null ? partial : {}
    ) as Record<string, unknown>;
    if ('tursoDatabaseUrl' in raw || 'tursoAuthToken' in raw) {
      try {
        await initDb();
      } catch (error) {
        // initDb already falls back to a local-only client; only a fatal local
        // open failure lands here. Never reject the settings update.
        console.error('[note-app] failed to initialize sync db:', error);
      }
    }
    return next;
  });

  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 900,
    minWidth: 600,
    minHeight: 400,
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 12, y: 12 },
    show: false,
    autoHideMenuBar: true,
    resizable: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
    },
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // select + import a folder of markdown notes (one-time)
  ipcMain.handle('select-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    if (canceled) return null;
    return { folderPath: filePaths[0] };
  });

  ipcMain.handle('import-notes', async (_, folderPath: string) => {
    const settings = (await loadSettings()) ?? DEFAULT_SETTINGS;
    if (settings.notesImported) {
      return { folders: 0, notes: 0 };
    }
    const result = await importFilesFromFolder(folderPath);
    await updateSettings({ notesFolder: folderPath, notesImported: true });
    return result;
  });

  // folder CRUD
  ipcMain.handle(
    'create-folder',
    async (_, name: string, parentId: number | null) => {
      return await createFolder(name, parentId);
    },
  );

  ipcMain.handle('rename-folder', async (_, id: number, name: string) => {
    await renameFolder(id, name);
    return true;
  });

  ipcMain.handle('delete-folder', async (_, id: number) => {
    await deleteFolder(id);
    return true;
  });

  // note CRUD
  ipcMain.handle(
    'create-note',
    async (_, folderId: number | null, title: string) => {
      return await createNote(title, folderId);
    },
  );

  ipcMain.handle('read-note', async (_, id: number) => {
    return await readNoteContent(id);
  });

  ipcMain.handle('save-note', async (_, id: number, content: string) => {
    await saveNoteContent(id, content);
    void syncNow();
    return true;
  });

  ipcMain.handle('rename-note', async (_, id: number, title: string) => {
    await renameNote(id, title);
    return true;
  });

  ipcMain.handle('delete-note', async (_, id: number) => {
    await deleteNote(id);
    return true;
  });

  // tree + daily notes
  ipcMain.handle('read-tree', async () => {
    return await readTree();
  });

  ipcMain.handle('list-daily-notes', async () => {
    return await listDailyNotes();
  });

  ipcMain.handle('create-daily-note', async (_, dateStr: string) => {
    return await createDailyNote(dateStr, dailySeed(dateStr));
  });

  // sync
  ipcMain.handle('sync-now', async () => {
    return await syncNow();
  });

  ipcMain.handle('get-sync-status', async () => {
    return await getSyncStatus();
  });

  // resize window
  ipcMain.handle('resize-window', async (_, width: number, height: number) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      win.setSize(width, height);
      win.center();
    }
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron');

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  await initDb();
  await runMigrations(getClient());

  const loaded = (await loadSettings()) ?? DEFAULT_SETTINGS;
  if (loaded.notesFolder && !loaded.notesImported) {
    try {
      await importFilesFromFolder(loaded.notesFolder);
      await updateSettings({ notesImported: true });
    } catch {
      await updateSettings({ notesFolder: '' });
    }
  }
  void syncNow();

  createWindow();

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
