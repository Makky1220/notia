import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron';
import { join } from 'path';
import * as fs from 'fs/promises';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import simpleGit from 'simple-git';
import icon from '../../resources/icon.png?asset';
import { loadSettings, updateSettings } from './settings';
import { searchNoteFiles } from './note-search';
import type { TreeNode } from '../preload/index.d';

const EXCLUDED_DIRS = ['.git', 'node_modules', '.vscode', '.DS_Store'];

async function readDirectoryTree(dirPath: string): Promise<any[]> {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const items: any[] = [];

  for (const entry of entries) {
    if (EXCLUDED_DIRS.includes(entry.name)) continue;

    const fullPath = join(dirPath, entry.name);

    if (entry.isDirectory()) {
      const children = await readDirectoryTree(fullPath);
      items.push({
        name: entry.name,
        path: fullPath,
        type: 'folder',
        children,
      });
    } else if (entry.name.endsWith('.md')) {
      items.push({
        name: entry.name.replace('.md', ''),
        path: fullPath,
        type: 'file',
      });
    }
  }

  return items.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function createWindow(): void {
  // app settings
  ipcMain.handle('read-settings', async () => {
    return await loadSettings();
  });

  ipcMain.handle('update-settings', async (_, partial: unknown) => {
    return await updateSettings(partial);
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

  // select Folder
  ipcMain.handle('select-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    if (canceled) return null;

    const folderPath = filePaths[0];
    const files = await fs.readdir(folderPath);

    const markdownFiles = files
      .filter((file) => file.endsWith('.md'))
      .map((file) => ({
        name: file.replace('.md', ''),
        path: join(folderPath, file),
      }));

    return { folderPath, files: markdownFiles };
  });

  // select read notes
  ipcMain.handle('read-note', async (_, filePath: string) => {
    return await fs.readFile(filePath, 'utf-8');
  });

  // create note
  ipcMain.handle(
    'create-note',
    async (_, folderPath: string, title: string) => {
      const filePath = join(folderPath, `${title}.md`);
      await fs.writeFile(filePath, '', 'utf-8');
      return { name: title, path: filePath };
    },
  );

  // save note
  ipcMain.handle('save-note', async (_, filePath: string, content: string) => {
    await fs.writeFile(filePath, content, 'utf-8');
    return true;
  });

  // delete note
  ipcMain.handle('delete-note', async (_, filePath: string) => {
    await fs.unlink(filePath);
    return true;
  });

  // rename note
  ipcMain.handle('rename-note', async (_, oldPath: string, newPath: string) => {
    await fs.rename(oldPath, newPath);
    return {
      name: newPath.split('/').pop()?.replace('.md', '') ?? '',
      path: newPath,
    };
  });

  // resize window
  ipcMain.handle('resize-window', async (_, width: number, height: number) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      win.setSize(width, height);
      win.center();
    }
  });

  // read directory tree
  ipcMain.handle('read-directory-tree', async (_, dirPath: string) => {
    return await readDirectoryTree(dirPath);
  });

  // search notes by filename
  ipcMain.handle(
    'search-notes',
    async (_, folderPath: string, query: string) => {
      if (!folderPath || !query.trim()) return [];
      const tree = (await readDirectoryTree(folderPath)) as TreeNode[];
      return searchNoteFiles(tree, folderPath, query);
    },
  );

  // create folder
  ipcMain.handle(
    'create-folder',
    async (_, parentPath: string, folderName: string) => {
      const folderPath = join(parentPath, folderName);
      await fs.mkdir(folderPath, { recursive: true });
      return {
        name: folderName,
        path: folderPath,
        type: 'folder',
        children: [],
      };
    },
  );

  // list daily note dates
  ipcMain.handle('list-daily-notes', async (_, folderPath: string) => {
    const dailyDir = join(folderPath, 'daily');
    try {
      const entries = await fs.readdir(dailyDir);
      return entries
        .filter((file) => /^\d{4}-\d{2}-\d{2}\.md$/.test(file))
        .map((file) => file.replace('.md', ''))
        .sort();
    } catch {
      return [];
    }
  });

  // create daily note for a specific date
  ipcMain.handle(
    'create-daily-note-for-date',
    async (_, folderPath: string, dateStr: string) => {
      const dailyDir = join(folderPath, 'daily');
      await fs.mkdir(dailyDir, { recursive: true });
      const filePath = join(dailyDir, `${dateStr}.md`);
      try {
        await fs.access(filePath);
      } catch {
        await fs.writeFile(filePath, `# ${dateStr}\n\n`, 'utf-8');
      }
      return { name: dateStr, path: filePath };
    },
  );

  // create daily note
  ipcMain.handle('create-daily-note', async (_, folderPath: string) => {
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    const dailyDir = join(folderPath, 'daily');
    await fs.mkdir(dailyDir, { recursive: true });
    const filePath = join(dailyDir, `${dateStr}.md`);
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, `# ${dateStr}\n\n`, 'utf-8');
    }
    return { name: dateStr, path: filePath };
  });

  // delete folder
  ipcMain.handle('delete-folder', async (_, folderPath: string) => {
    await fs.rm(folderPath, { recursive: true, force: true });
    return true;
  });

  // rename folder
  ipcMain.handle(
    'rename-folder',
    async (_, oldPath: string, newName: string) => {
      const parentDir = oldPath.substring(0, oldPath.lastIndexOf('/'));
      const newPath = join(parentDir, newName);
      await fs.rename(oldPath, newPath);
      return {
        name: newName,
        path: newPath,
        type: 'folder' as const,
        children: [],
      };
    },
  );

  // git instances cache
  const gitInstances = new Map<string, ReturnType<typeof simpleGit>>();

  function getGit(folderPath: string) {
    if (!gitInstances.has(folderPath)) {
      gitInstances.set(folderPath, simpleGit({ baseDir: folderPath }));
    }
    return gitInstances.get(folderPath)!;
  }

  // git init
  ipcMain.handle('git-init', async (_, folderPath: string) => {
    const git = getGit(folderPath);
    await git.init();
    return true;
  });

  // git check (whether .git exists)
  ipcMain.handle('git-check', async (_, folderPath: string) => {
    try {
      await fs.access(join(folderPath, '.git'));
      return true;
    } catch {
      return false;
    }
  });

  // git status
  ipcMain.handle('git-status', async (_, folderPath: string) => {
    const git = getGit(folderPath);
    const status = await git.status();
    const remotes = await git.getRemotes(true);
    const remote = remotes.find((r) => r.name === 'origin');
    const unstaged: { path: string; status: string }[] = [];
    for (const p of status.modified) unstaged.push({ path: p, status: 'M' });
    for (const p of status.deleted) unstaged.push({ path: p, status: 'D' });
    for (const p of status.created) unstaged.push({ path: p, status: 'A' });
    return {
      isRepo: true,
      branch: status.current ?? 'unknown',
      staged: status.files
        .filter((f) => f.index !== ' ')
        .map((f) => ({ path: f.path, status: f.index })),
      unstaged,
      conflicted: status.conflicted.map((p) => ({ path: p, status: 'C' })),
      untracked: status.not_added,
      ahead: status.ahead,
      behind: status.behind,
      hasRemote: !!remote,
      currentRemoteUrl: remote?.refs?.push ?? '',
    };
  });

  // git add
  ipcMain.handle('git-add', async (_, folderPath: string, files: string[]) => {
    const git = getGit(folderPath);
    await git.add(files);
    return true;
  });

  // git unstage
  ipcMain.handle(
    'git-unstage',
    async (_, folderPath: string, files: string[]) => {
      const git = getGit(folderPath);
      await git.raw(['restore', '--staged', ...files]);
      return true;
    },
  );

  // git commit
  ipcMain.handle(
    'git-commit',
    async (_, folderPath: string, message: string) => {
      const git = getGit(folderPath);
      await git.commit(message);
      return true;
    },
  );

  // git push
  ipcMain.handle('git-push', async (_, folderPath: string) => {
    const git = getGit(folderPath);
    const remotes = await git.getRemotes(true);
    const hasRemote = remotes.some((r) => r.name === 'origin');
    if (!hasRemote) {
      return { error: 'no_remote' };
    }
    const status = await git.status();
    await git.push('origin', status.current || 'main');
    return true;
  });

  // git pull (fast-forward only)
  ipcMain.handle('git-pull', async (_, folderPath: string) => {
    const git = getGit(folderPath);
    await git.pull(['--ff-only']);
    return true;
  });

  // git add remote
  ipcMain.handle(
    'git-add-remote',
    async (_, folderPath: string, url: string) => {
      const git = getGit(folderPath);
      await git.addRemote('origin', url);
      return true;
    },
  );

  // git diff
  ipcMain.handle(
    'git-diff',
    async (_, folderPath: string, file: string, staged?: boolean) => {
      const git = getGit(folderPath);
      const args = staged ? ['--cached', '--', file] : ['--', file];
      const diff = await git.raw(['diff', ...args]);
      return diff;
    },
  );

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
  electronApp.setAppUserModelId('com.electron');

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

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
