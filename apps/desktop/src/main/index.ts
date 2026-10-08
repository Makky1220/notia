import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { getDatabase } from './db/database';
import * as repo from './db/repositories';
import {
  exportMarkdownDirectory,
  importMarkdownDirectory,
} from './import-export';
import { authClient } from './auth/auth-client';
import { createSyncEngine, type SyncEngine } from './sync/sync-engine';
import type { AuthUser } from '@note-app/sync-contract';

// ---- auth (Better Auth + Electron) ----
// setupMain は protocol.registerSchemesAsPrivileged (user-image://) を登録するため、
// app ready の前に呼ぶ必要がある（公式ガイド: "must be called before the app is ready"）。
// OAuth・ディープリンクは廃止のためカスタムスキームの OS 登録 (scheme) は行わず、
// IPC ブリッジ (bridges) のみ有効化する。getWindow はコールバックのため遅延評価される。
authClient.setupMain({
  bridges: true,
  scheme: false,
  getWindow: () => BrowserWindow.getAllWindows()[0],
});

let syncEngine: SyncEngine | null = null;

function notifyLocalChange(): void {
  syncEngine?.notifyLocalChange();
}

function createWindow(): void {
  // ---- settings (synced app preferences, stored in SQLite) ----
  ipcMain.handle('settings:get', async () => {
    return repo.getStoredSettings(getDatabase());
  });

  ipcMain.handle('settings:set', async (_, partial: unknown) => {
    const settings = repo.storeSettings(
      getDatabase(),
      (partial ?? {}) as Record<string, unknown>,
    );
    notifyLocalChange();
    return settings;
  });

  // ---- tree / notes / folders ----
  ipcMain.handle('tree:get', async () => {
    return repo.getTree(getDatabase());
  });

  ipcMain.handle(
    'note:create',
    async (_, input?: { title?: string; folderId?: string | null }) => {
      // タイトルは空のまま作成する（無題ノートは UI 側で "Untitled" と表示する）
      const title = input?.title?.trim() ?? '';
      const note = repo.createNote(getDatabase(), {
        title,
        folderId: input?.folderId ?? null,
      });
      notifyLocalChange();
      return note;
    },
  );

  ipcMain.handle('note:read', async (_, id: string) => {
    return repo.getNote(getDatabase(), id);
  });

  ipcMain.handle('note:save', async (_, id: string, content: string) => {
    const note = repo.saveNoteContent(getDatabase(), id, content);
    notifyLocalChange();
    return note;
  });

  ipcMain.handle('note:rename', async (_, id: string, title: string) => {
    const note = repo.renameNote(getDatabase(), id, title);
    notifyLocalChange();
    return note;
  });

  ipcMain.handle('note:delete', async (_, id: string) => {
    repo.deleteNote(getDatabase(), id);
    notifyLocalChange();
    return true;
  });

  ipcMain.handle(
    'folder:create',
    async (_, input?: { name?: string; parentId?: string | null }) => {
      const name = input?.name?.trim() || `folder ${Date.now()}`;
      const folder = repo.createFolder(getDatabase(), {
        name,
        parentId: input?.parentId ?? null,
      });
      notifyLocalChange();
      return folder;
    },
  );

  ipcMain.handle('folder:rename', async (_, id: string, name: string) => {
    const folder = repo.renameFolder(getDatabase(), id, name);
    notifyLocalChange();
    return folder;
  });

  ipcMain.handle('folder:delete', async (_, id: string) => {
    const deletedNoteIds = repo.deleteFolder(getDatabase(), id);
    notifyLocalChange();
    return deletedNoteIds;
  });

  // ---- tags ----
  ipcMain.handle('tags:list', async () => {
    return repo.listTags(getDatabase());
  });

  ipcMain.handle('tags:create', async (_, name: string) => {
    const tag = repo.createTag(getDatabase(), name ?? '');
    notifyLocalChange();
    return tag;
  });

  ipcMain.handle('tags:rename', async (_, id: string, name: string) => {
    const tag = repo.renameTag(getDatabase(), id, name);
    notifyLocalChange();
    return tag;
  });

  ipcMain.handle('tags:delete', async (_, id: string) => {
    repo.deleteTag(getDatabase(), id);
    notifyLocalChange();
  });

  ipcMain.handle('tags:get-note-tags', async (_, noteId: string) => {
    return repo.getNoteTags(getDatabase(), noteId);
  });

  ipcMain.handle(
    'tags:set-note-tags',
    async (_, noteId: string, tagIds: string[]) => {
      const tags = repo.setNoteTags(getDatabase(), noteId, tagIds ?? []);
      notifyLocalChange();
      return tags;
    },
  );

  // 複数タグ選択時の絞り込み（OR 結合）。戻り値はサイドバー一覧用の最小形。
  ipcMain.handle('tags:list-notes', async (_, tagIds: string[]) => {
    const notes = repo.listNotesByTag(getDatabase(), tagIds ?? []);
    return notes.map((note) => ({
      id: note.id,
      title: note.title,
      folderId: note.folderId,
      updatedAt: note.updatedAt,
    }));
  });

  // ---- trash (ゴミ箱: 一覧 / 復元 / 完全削除 / 空にする) ----
  ipcMain.handle('trash:list', async () => {
    return repo.listTrashedNotes(getDatabase());
  });

  ipcMain.handle('trash:restore', async (_, id: string) => {
    const note = repo.restoreNote(getDatabase(), id);
    notifyLocalChange();
    return note;
  });

  ipcMain.handle('trash:purge', async (_, id: string) => {
    const purged = repo.purgeNote(getDatabase(), id);
    notifyLocalChange();
    return purged;
  });

  ipcMain.handle('trash:purge-all', async () => {
    const purged = repo.purgeAllTrashed(getDatabase());
    notifyLocalChange();
    return purged;
  });

  // ---- search ----
  ipcMain.handle('notes:search', async (_, query: string) => {
    return repo.searchNotes(getDatabase(), query ?? '');
  });

  // ---- daily notes ----
  ipcMain.handle('daily:list', async () => {
    return repo.listDailyNotes(getDatabase());
  });

  ipcMain.handle('daily:get-or-create', async (_, dateStr?: string) => {
    const day = dateStr ?? new Date().toISOString().split('T')[0];
    const result = repo.getOrCreateDailyNote(getDatabase(), day);
    notifyLocalChange();
    return result;
  });

  // ---- sync / auth (M2.3) ----
  ipcMain.handle('sync:get-status', async () => {
    return syncEngine?.getStatus() ?? null;
  });

  ipcMain.handle('sync:pull', async () => {
    if (!syncEngine) return null;
    return syncEngine.pull();
  });

  ipcMain.handle('auth:user-changed', async () => {
    syncEngine?.onAuthChanged();
  });

  // Email+Password ログイン（アプリ内フォーム → main プロセスで直接サインイン）。
  // better-auth electron プラグインの fetch フックが set-cookie を暗号化ストレージに
  // 永続化するため、システムブラウザやディープリンクは不要。
  ipcMain.handle(
    'auth:sign-in',
    async (
      _event,
      input: { email?: string; password?: string } | null,
    ): Promise<{ ok: true; user: unknown } | { ok: false; error: string }> => {
      const email = input?.email?.trim() ?? '';
      const password = input?.password ?? '';
      if (!email || !password) {
        return {
          ok: false,
          error: 'メールアドレスとパスワードを入力してください',
        };
      }
      try {
        const res = await authClient.signIn.email({ email, password });
        if (res.error) {
          return {
            ok: false,
            error:
              res.error.message ??
              'メールアドレスまたはパスワードが正しくありません',
          };
        }
        // better-auth クライアントの推論型は sign-in 応答の `user` を含まないため、
        // サーバー応答形状 ({ redirect, token, url, user }) に合わせて明示型で受ける。
        const user = (res as unknown as { user?: AuthUser }).user;
        if (!user) {
          return { ok: false, error: 'サインインに失敗しました' };
        }
        syncEngine?.onAuthChanged();
        return { ok: true, user };
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error ? error.message : 'サインインに失敗しました',
        };
      }
    },
  );

  // ---- import / export ----
  ipcMain.handle('import:markdown', async () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Markdown folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const summary = await importMarkdownDirectory(
      getDatabase(),
      result.filePaths[0],
    );
    notifyLocalChange();
    return summary;
  });

  ipcMain.handle('export:markdown', async () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Export Markdown folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return exportMarkdownDirectory(getDatabase(), result.filePaths[0]);
  });

  // ---- window ----
  ipcMain.handle('resize-window', async (_, width: number, height: number) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      win.setSize(width, height);
      win.center();
    }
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

  // フォーカス時に別端末で発生した変更を取り込む（throttle 付き）
  mainWindow.on('focus', () => {
    syncEngine?.notifyWindowFocused();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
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
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.note-app.app');

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // ---- sync engine (M2.3) ----
  syncEngine = createSyncEngine(getDatabase());
  // 起動時: ログイン済みなら差分を取り込む
  syncEngine.onAuthChanged();

  // 起動時に retention を過ぎたゴミ箱ノートを自動 purge（全端末へ伝搬）
  const retentionDays =
    repo.getStoredSettings(getDatabase()).trash.retentionDays;
  const swept = repo.sweepExpiredTrash(getDatabase(), retentionDays);
  if (swept > 0) notifyLocalChange();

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

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
