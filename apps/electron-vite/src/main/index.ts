import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  dialog,
  type IpcMainInvokeEvent,
} from 'electron';
import { basename, join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import {
  IMAGE_EXTENSIONS,
  type AttachImageInput,
  type PickImagesResult,
} from '#shared/image';
import { isTagColor, isTagFilterMode, normalizeTagId } from '#shared/tag-meta';
import { WINDOW_CONTROLS_CHANNELS } from '#shared/window-controls';
import icon from '../../resources/icon.png?asset';
import { configureAppIdentity } from './app-identity';
import { installAssetProtocol, registerAssetScheme } from './asset-protocol';
import { getDatabase } from './db/database';
import * as repo from './db/repositories';
import { buildGraph } from './graph/graph-data';
import { exportMarkdownDirectory } from './import-export';
import { attachImage } from './vault/assets';
import {
  listTagSummaries,
  reorderTagRegistry,
  setTagColorInRegistry,
  summarizeDbTags,
} from './vault/tag-meta';
import * as vault from './vault/vault-repository';
import * as git from './vault/git';
import { enqueueVaultMutation } from './vault/vault-mutation-queue';
import { createVaultService } from './vault/vault-service';
import { importMarkdownIntoVault } from './vault/vault-import';
import {
  applyWindowBackdrop,
  backdropForPlatform,
  FALLBACK_BACKGROUND,
} from './window-backdrop';
import { toggleMaximize, wireMaximizeEvents } from './window-controls';
import { normalizeWindowSize } from './window-size';
import { configureUpdater } from './updater';

// The application identity (and its userData directory) must be configured
// before any module asks Electron for the userData path.
configureAppIdentity();

// The custom protocol must be registered before `app.whenReady()`.
registerAssetScheme();

const db = getDatabase();
const vaultService = createVaultService({
  db,
  onChanged: (paths) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('vault:changed', paths);
    }
  },
});

function vaultRoot(): string {
  const root = vaultService.getRoot();
  if (!root) throw new Error('vault not configured');
  return root;
}

/** Sidebar list shape: drop note content from a repository row. */
function toNoteMeta(note: repo.Note) {
  return {
    id: note.id,
    title: note.title,
    folderId: note.folderId,
    updatedAt: note.updatedAt,
  };
}

function registerIpcHandlers(): void {
  // ---- settings (synced app preferences, stored in SQLite) ----
  ipcMain.handle('settings:get', async () => {
    return repo.getStoredSettings(db);
  });

  ipcMain.handle('settings:set', async (event, partial: unknown) => {
    const stored = repo.storeSettings(
      db,
      (partial ?? {}) as Record<string, unknown>,
    );
    // 背景材質はウィンドウの native プロパティなので、設定変更時に適用する。
    if (
      typeof partial === 'object' &&
      partial !== null &&
      'appearance' in partial
    ) {
      for (const win of BrowserWindow.getAllWindows()) {
        applyWindowBackdrop(
          win,
          process.platform,
          stored.appearance.transparentBackground,
        );
      }
    }
    // 設定変更を他ウィンドウへ通知（別ウィンドウの設定画面も即時反映するため）。
    // 送信元には返さない。送信元は自分で optimistic に state を更新しており、
    // 正規化済みの古い値で入力中フィールドを上書きしないようにする。
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.webContents.id === event.sender.id) continue;
      win.webContents.send('settings:changed', stored);
    }
    return stored;
  });

  // ---- tree / notes / folders ----
  ipcMain.handle('tree:get', async () => {
    return repo.getTree(db);
  });

  ipcMain.handle(
    'note:create',
    async (
      _,
      input?: { title?: string; folderId?: string | null; content?: string },
    ) => {
      // タイトルは空のまま作成する（無題ノートは UI 側で "Untitled" と表示する）
      const title = input?.title?.trim() ?? '';
      return vault.createNote(db, vaultRoot(), {
        title,
        folderId: input?.folderId ?? null,
        content: input?.content,
      });
    },
  );

  ipcMain.handle('note:read', async (_, id: string) => {
    return repo.getNote(db, id);
  });

  // サイドバーのドラッグ用: ノート id → vault 内ファイルの絶対パス。
  // ドラッグ開始時に同期的に dataTransfer へ書くため、事前取得できる形で返す。
  ipcMain.handle('note:paths', async () => {
    const root = vaultRoot();
    return repo.listNotePaths(db).map(({ id, relPath }) => ({
      id,
      path: join(root, relPath),
    }));
  });

  ipcMain.handle('note:save', async (_, id: string, content: string) => {
    return vault.saveNoteContent(db, vaultRoot(), id, content);
  });

  ipcMain.handle('note:rename', async (_, id: string, title: string) => {
    return vault.renameNote(db, vaultRoot(), id, title);
  });

  ipcMain.handle(
    'note:move',
    async (_, id: string, folderId: string | null) => {
      return vault.moveNote(db, vaultRoot(), id, folderId ?? null);
    },
  );

  ipcMain.handle('note:delete', async (_, id: string) => {
    await vault.deleteNote(db, vaultRoot(), id);
    return true;
  });

  ipcMain.handle(
    'folder:create',
    async (_, input?: { name?: string; parentId?: string | null }) => {
      const name = input?.name?.trim() || `folder ${Date.now()}`;
      return vault.createFolder(db, vaultRoot(), {
        name,
        parentId: input?.parentId ?? null,
      });
    },
  );

  ipcMain.handle('folder:rename', async (_, id: string, name: string) => {
    return vault.renameFolder(db, vaultRoot(), id, name);
  });

  ipcMain.handle('folder:delete', async (_, id: string) => {
    return vault.deleteFolder(db, vaultRoot(), id);
  });

  // ---- tags ----
  ipcMain.handle('tags:list', async () => {
    const root = vaultService.getRoot();
    if (!root) return summarizeDbTags(repo.listTagsWithCounts(db));
    return listTagSummaries(db, root);
  });

  ipcMain.handle('tags:create', async (_, name: string) => {
    return vault.createTag(db, vaultRoot(), name ?? '');
  });

  ipcMain.handle(
    'tags:add-to-note',
    async (_, noteId: string, name: string) => {
      return vault.addTagToNote(db, vaultRoot(), noteId, name ?? '');
    },
  );

  ipcMain.handle(
    'tags:remove-from-note',
    async (_, noteId: string, tagId: string) => {
      return vault.removeTagFromNote(db, vaultRoot(), noteId, tagId ?? '');
    },
  );

  ipcMain.handle('tags:rename', async (_, id: string, name: string) => {
    return vault.renameTag(db, vaultRoot(), id, name);
  });

  ipcMain.handle('tags:delete', async (_, id: string) => {
    await vault.deleteTag(db, vaultRoot(), id);
  });

  ipcMain.handle('tags:get-note-tags', async (_, noteId: string) => {
    return repo.getNoteTags(db, noteId);
  });

  ipcMain.handle(
    'tags:set-note-tags',
    async (_, noteId: string, tagIds: string[]) => {
      return vault.setNoteTags(db, vaultRoot(), noteId, tagIds ?? []);
    },
  );

  // タグの色（プリセットキー or null）。更新後の一覧を返して再取得を省く。
  ipcMain.handle(
    'tags:set-color',
    async (_, id: string, name: string, color: unknown) => {
      const root = vaultRoot();
      const tagId = normalizeTagId(id ?? '');
      if (tagId === null) return listTagSummaries(db, root);
      return enqueueVaultMutation(root, async () => {
        await setTagColorInRegistry(
          root,
          tagId,
          name ?? '',
          isTagColor(color) ? color : null,
        );
        return listTagSummaries(db, root);
      });
    },
  );

  // 手動並び順。更新後の一覧を返す。
  ipcMain.handle(
    'tags:reorder',
    async (_, ordered: { id: string; name: string }[]) => {
      const root = vaultRoot();
      const seen = new Set<string>();
      const safe = (Array.isArray(ordered) ? ordered : []).flatMap((entry) => {
        if (typeof entry?.name !== 'string') return [];
        const tagId = normalizeTagId(entry.id ?? '');
        if (tagId === null || seen.has(tagId)) return [];
        seen.add(tagId);
        return [{ id: tagId, name: entry.name }];
      });
      return enqueueVaultMutation(root, async () => {
        await reorderTagRegistry(root, safe);
        return listTagSummaries(db, root);
      });
    },
  );

  // 複数タグ選択時の絞り込み。mode = any (OR) / all (AND)。
  ipcMain.handle(
    'tags:list-notes',
    async (_, tagIds: string[], mode: unknown) => {
      const notes = repo.listNotesByTag(
        db,
        tagIds ?? [],
        isTagFilterMode(mode) ? mode : 'any',
      );
      return notes.map(toNoteMeta);
    },
  );

  // タグが 1 つも付いていないノート。
  ipcMain.handle('tags:list-untagged', async () => {
    return repo.listUntaggedNotes(db).map(toNoteMeta);
  });

  // ---- trash (ゴミ箱: 一覧 / 復元 / 完全削除 / 空にする) ----
  ipcMain.handle('trash:list', async () => {
    return repo.listTrashedNotes(db);
  });

  ipcMain.handle('trash:restore', async (_, id: string) => {
    return vault.restoreNote(db, vaultRoot(), id);
  });

  ipcMain.handle('trash:purge', async (_, id: string) => {
    return vault.purgeNote(db, vaultRoot(), id);
  });

  ipcMain.handle('trash:purge-all', async () => {
    return vault.purgeAllTrashed(db, vaultRoot());
  });

  // ---- search ----
  ipcMain.handle('notes:search', async (_, query: string) => {
    return repo.searchNotes(db, query ?? '');
  });

  // ---- daily notes ----
  ipcMain.handle('daily:list', async () => {
    return repo.listDailyNotes(db);
  });

  ipcMain.handle('daily:get-or-create', async (_, dateStr?: string) => {
    const day = dateStr ?? new Date().toISOString().split('T')[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new Error(`invalid daily note date: ${day}`);
    }
    const relPath = `daily/${day}.md`;
    const existed =
      db
        .prepare(
          `SELECT 1 AS found FROM notes
           WHERE rel_path = ? AND deleted_at IS NULL`,
        )
        .get(relPath) !== undefined;
    const note = await vault.getOrCreateDailyNote(db, vaultRoot(), day);
    return { note, created: !existed };
  });

  // ---- templates ----
  ipcMain.handle('templates:list', async () => {
    return vault.listTemplates(vaultRoot());
  });

  ipcMain.handle('templates:read', async (_, filename: string) => {
    return vault.readTemplate(vaultRoot(), filename);
  });

  // ---- graph ----
  ipcMain.handle('graph:get', async () => {
    // `repo.listNotes` は rel_path を返さないため、リンク解決規則 1（相対パス一致）に
    // 必要な列を読み取り専用クエリで取得する（daily:get-or-create と同じ方針）。
    const rows = db
      .prepare(
        `SELECT id, title, folder_id, updated_at, rel_path, content
         FROM notes WHERE deleted_at IS NULL
         ORDER BY title COLLATE NOCASE`,
      )
      .all() as unknown as {
      id: string;
      title: string;
      folder_id: string | null;
      updated_at: number;
      rel_path: string | null;
      content: string;
    }[];
    return buildGraph(
      rows.map((row) => ({
        id: row.id,
        title: row.title,
        folderId: row.folder_id,
        updatedAt: row.updated_at,
        relPath: row.rel_path,
        content: row.content,
      })),
    );
  });

  // ---- vault ----
  ipcMain.handle('vault:get', async () => {
    return {
      path: vaultService.getRoot(),
      gitEnabled: vaultService.isGitEnabled(),
    };
  });

  // ---- git (vault change management) ----
  ipcMain.handle('git:status', async () => {
    const root = vaultService.getRoot();
    if (!root) return [];
    return git.getStatus(root);
  });

  ipcMain.handle('git:log', async (_: unknown, limit?: number) => {
    const root = vaultService.getRoot();
    if (!root) return [];
    // Clamp renderer-supplied limit to a sane positive range before passing to git.
    const safeLimit =
      typeof limit === 'number' && Number.isFinite(limit) && limit > 0
        ? Math.min(limit, 1000)
        : 50;
    return git.getLog(root, safeLimit);
  });

  ipcMain.handle(
    'git:diff',
    async (_: unknown, path?: string, cached = false) => {
      const root = vaultService.getRoot();
      if (!root) return '';
      if (path && !git.isPathInVault(root, path)) {
        throw new Error(`path is outside vault root: ${path}`);
      }
      return git.getDiff(root, path, cached);
    },
  );

  ipcMain.handle(
    'git:commit',
    async (_: unknown, message: string): Promise<git.GitCommitResult> => {
      const root = vaultService.getRoot();
      if (!root) return { committed: false };
      return git.commit(root, message);
    },
  );

  function gitPathOp(
    op: (root: string, path: string) => Promise<void>,
  ): (_: unknown, path: string) => Promise<void> {
    return async (_, path) => {
      const root = vaultService.getRoot();
      if (!root) return;
      if (!git.isPathInVault(root, path)) {
        throw new Error(`path is outside vault root: ${path}`);
      }
      await op(root, path);
    };
  }

  ipcMain.handle('git:stage', gitPathOp(git.stageFile));
  ipcMain.handle('git:unstage', gitPathOp(git.unstageFile));
  ipcMain.handle('git:discard', gitPathOp(git.discardFile));

  ipcMain.handle('vault:choose', async () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Choose vault folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    const path = result.filePaths[0];
    if (result.canceled || !path) return null;
    await vaultService.open(path);
    repo.storeSettings(db, { vault: { path } });
    return {
      path,
      gitEnabled: vaultService.isGitEnabled(),
    };
  });

  // ---- import / export ----
  ipcMain.handle('import:markdown', async () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Markdown folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return importMarkdownIntoVault(db, vaultRoot(), result.filePaths[0]);
  });

  ipcMain.handle('export:markdown', async () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Export Markdown folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return exportMarkdownDirectory(db, result.filePaths[0]);
  });

  // ---- images (vault assets) ----
  ipcMain.handle('image:attach', async (_, input?: AttachImageInput) => {
    return attachImage(vaultRoot(), input ?? {});
  });

  ipcMain.handle('image:pick', async (): Promise<PickImagesResult | null> => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return null;
    const result = await dialog.showOpenDialog(win, {
      title: 'Insert images',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: [...IMAGE_EXTENSIONS] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;

    const root = vaultRoot();
    const relPaths: string[] = [];
    const errors: string[] = [];
    for (const filePath of result.filePaths) {
      try {
        const attached = await attachImage(root, { sourcePath: filePath });
        relPaths.push(attached.relPath);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${basename(filePath)}: ${message}`);
      }
    }
    return { relPaths, errors };
  });

  // ---- window ----
  ipcMain.handle(WINDOW_CONTROLS_CHANNELS.minimize, async (event) => {
    windowFromEvent(event)?.minimize();
  });

  ipcMain.handle(WINDOW_CONTROLS_CHANNELS.toggleMaximize, async (event) => {
    const win = windowFromEvent(event);
    if (!win) return false;
    return toggleMaximize(win);
  });

  ipcMain.handle(WINDOW_CONTROLS_CHANNELS.close, async (event) => {
    windowFromEvent(event)?.close();
  });

  ipcMain.handle(WINDOW_CONTROLS_CHANNELS.isMaximized, async (event) => {
    return windowFromEvent(event)?.isMaximized() ?? false;
  });

  ipcMain.handle('resize-window', async (_, width: number, height: number) => {
    const size = normalizeWindowSize(width, height);
    if (!size) return;
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      win.setSize(size.width, size.height);
      win.center();
    }
  });

  // 設定ウィンドウを開く。重複して開かないよう既存ウィンドウがあればフォーカスする。
  ipcMain.handle('open-settings-window', async () => {
    const existing = BrowserWindow.getAllWindows().find(
      (w) =>
        !w.isDestroyed() && w.webContents.getURL().includes('settings.html'),
    );
    if (existing) {
      existing.focus();
      return;
    }
    createSettingsWindow();
  });
}

/** IPC を送ってきた renderer を所有するウィンドウを返す。 */
function windowFromEvent(event: IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

function createWindow(): void {
  // 起動時に保存済みの透過設定を読み、初回描画から背景材質を反映する。
  const backdrop = backdropForPlatform(
    process.platform,
    repo.getStoredSettings(db).appearance.transparentBackground,
  );
  // macOS vibrancy / Windows acrylic のいずれかが有効か。
  const backdropEnabled =
    backdrop.vibrancy !== null || backdrop.backgroundMaterial === 'acrylic';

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
    // 透過オフ時のフォールバック。既定ダークのウィンドウ色にして初回描画の
    // 白フラッシュを防ぐ。透過オン時はこの option を渡さない（Electron が
    // WebContents 背景を透明化し、native 材質が背後に見える）。
    ...(backdropEnabled ? {} : { backgroundColor: FALLBACK_BACKGROUND }),
    // macOS vibrancy / Windows acrylic。設定で有効なときのみ（Linux では付かない）。
    ...(backdrop.vibrancy
      ? {
          vibrancy: backdrop.vibrancy,
          visualEffectState: backdrop.visualEffectState,
        }
      : {}),
    ...(backdrop.backgroundMaterial === 'acrylic'
      ? { backgroundMaterial: backdrop.backgroundMaterial }
      : {}),
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
    },
  });

  // Windows/Linux のカスタムウィンドウコントロールへ最大化状態を通知する。
  wireMaximizeEvents(mainWindow, (maximized) => {
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send(
        WINDOW_CONTROLS_CHANNELS.maximizedChanged,
        maximized,
      );
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
    mainWindow.webContents.openDevTools();
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

/** 設定専用ウィンドウを作成する（メインウィンドウとは独立）。 */
function createSettingsWindow(): void {
  const settingsWindow = new BrowserWindow({
    width: 900,
    height: 700,
    minWidth: 600,
    minHeight: 400,
    frame: true,
    titleBarStyle: 'default',
    show: false,
    autoHideMenuBar: true,
    resizable: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
    },
  });

  settingsWindow.on('ready-to-show', () => {
    settingsWindow.show();
  });

  settingsWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void settingsWindow.loadURL(
      new URL('settings.html', process.env['ELECTRON_RENDERER_URL']).href,
    );
  } else {
    void settingsWindow.loadFile(join(__dirname, '../renderer/settings.html'));
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
void app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.notia.app');

  // Packaged builds get the dock icon from the bundle; Mirror it in dev.
  if (is.dev && process.platform === 'darwin') {
    app.dock?.setIcon(icon);
  }

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // Serve vault images to the renderer before the window loads.
  installAssetProtocol(() => vaultService.getRoot());

  // IPC handlers are registered once for the app lifetime; window re-creation
  // (e.g. macOS dock activate) must not register them a second time.
  registerIpcHandlers();

  // Auto-updater (GitHub Releases). Checks on startup and exposes manual check
  // to the renderer via IPC.
  configureUpdater();

  createWindow();

  // 起動時に保存済み vault を開く（DB → vault 移行 + インデックス再構築）。
  const settings = repo.getStoredSettings(db);
  const savedVault = settings.vault.path;
  if (savedVault) {
    try {
      await vaultService.open(savedVault);
    } catch (error) {
      console.error('[vault] failed to open saved vault:', error);
    }
  }

  // vault が開いているときだけ retention を過ぎたゴミ箱ノートを sweep する。
  const root = vaultService.getRoot();
  if (root) {
    try {
      await vault.sweepExpiredTrash(db, root, settings.trash.retentionDays);
    } catch (error) {
      console.error('[vault] failed to sweep expired trash:', error);
    }
  }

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
