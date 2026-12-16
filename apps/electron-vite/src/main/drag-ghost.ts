import { app, BrowserWindow, screen } from 'electron';

import {
  dragGhostHtml,
  GHOST_PLACEHOLDER_PNG,
  isPngDataUrl,
  type DragGhostOptions,
} from '#shared/drag-ghost';

import { traceDrag } from './drag-trace';

/**
 * HTML5 のネイティブドラッグ画像は macOS でカーソルより遅れて追従することが
 * ある。ここでは透明・クリック透過・最前面の小さなウィンドウをゴーストとして
 * 作り、カーソル位置を毎フレーム読んで移動させる。描画は別ウィンドウなので
 * アプリ本体の再描画に影響されず、ドラッグ中も正確に追従する。
 *
 * ウィンドウはドラッグ中に新規作成すると OS のドラッグを乱すことがあるため、
 * 起動時に 1 枚だけ作り（`prewarmDragGhost`）、以降は再利用する。
 */

const CURSOR_POLL_MS = 8;
const MAX_LIFETIME_MS = 60_000;
const MAX_GHOST_SIZE = 4000;
/**
 * カーソルからゴーストウィンドウの左上までの余白。
 *
 * カーソルがゴーストウィンドウの上に乗ると、macOS は最前面のこのウィンドウを
 * ドロップ先として扱い、下にあるターミナルなどへドロップが届かなくなる
 * （ドロップがゴーストの消滅まで遅れる）。ウィンドウをカーソルの右下へ
 * ずらして、カーソルが絶対にウィンドウ内に入らないようにする。
 */
const GHOST_CURSOR_GAP = 12;

let ghost: BrowserWindow | null = null;
let ghostReady = false;
/** `did-finish-load` 前に来たドラッグ開始要求（初回のみ）。 */
let pendingOptions: DragGhostOptions | null = null;
let moveTimer: NodeJS.Timeout | null = null;
let lifetimeTimer: NodeJS.Timeout | null = null;
let lastCursorLogAt = 0;

function clearTimers(): void {
  if (moveTimer) {
    clearInterval(moveTimer);
    moveTimer = null;
  }
  if (lifetimeTimer) {
    clearTimeout(lifetimeTimer);
    lifetimeTimer = null;
  }
}

function moveGhostToCursor(): void {
  if (!ghost || ghost.isDestroyed()) return;
  const point = screen.getCursorScreenPoint();
  const now = Date.now();
  if (now - lastCursorLogAt >= 250) {
    lastCursorLogAt = now;
    traceDrag(`main:cursor ${point.x},${point.y}`);
  }
  ghost.setPosition(
    point.x + GHOST_CURSOR_GAP,
    point.y + GHOST_CURSOR_GAP,
    false,
  );
}

function normalize(
  options: DragGhostOptions,
): { iconDataUrl: string; width: number; height: number } | null {
  if (!isPngDataUrl(options.iconDataUrl)) return null;
  const width = Math.round(options.width);
  const height = Math.round(options.height);
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_GHOST_SIZE ||
    height > MAX_GHOST_SIZE
  ) {
    return null;
  }
  return { iconDataUrl: options.iconDataUrl, width, height };
}

function createGhostWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1,
    height: 1,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: { sandbox: true },
  });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // macOS では `visibleOnFullScreen: true` を付けると activation policy が
  // accessory に切り替わり、アプリが Dock とメニューバーから消える。
  // ゴーストを全画面アプリの上に出しつつ、通常のアプリのまま保つ。
  if (process.platform === 'darwin') {
    app.setActivationPolicy('regular');
  }
  win.on('closed', () => {
    if (ghost === win) {
      ghost = null;
      ghostReady = false;
    }
  });

  const url = `data:text/html;charset=utf-8,${encodeURIComponent(
    dragGhostHtml(GHOST_PLACEHOLDER_PNG),
  )}`;
  void win.loadURL(url);
  win.webContents.once('did-finish-load', () => {
    if (win.isDestroyed()) return;
    ghostReady = true;
    traceDrag('main:ghost-ready');
    if (pendingOptions) {
      const queued = pendingOptions;
      pendingOptions = null;
      showGhost(win, queued);
    }
  });
  return win;
}

function showGhost(win: BrowserWindow, options: DragGhostOptions): void {
  const size = normalize(options);
  if (!size) {
    endDragGhost();
    return;
  }
  clearTimers();
  traceDrag(`main:ghost-show ${size.width}x${size.height}`);

  win.setContentSize(size.width, size.height);
  // 画像だけ差し替える。ベース64文字列は引用符を含まないので安全に埋め込める。
  void win.webContents
    .executeJavaScript(
      `(function(){var img=document.getElementById('ghost');if(img){img.src=${JSON.stringify(
        size.iconDataUrl,
      )};}})()`,
      true,
    )
    .catch(() => undefined);

  lastCursorLogAt = 0;
  moveGhostToCursor();
  if (!win.isVisible()) win.showInactive();
  moveTimer = setInterval(moveGhostToCursor, CURSOR_POLL_MS);
  // dragend が届かない場合でも、ゴーストが残り続けないようにする。
  lifetimeTimer = setTimeout(() => {
    traceDrag('main:lifetime-timeout');
    endDragGhost();
  }, MAX_LIFETIME_MS);
}

/** 起動時にゴーストウィンドウを温めておく（初回ドラッグの遅延をなくす）。 */
export function prewarmDragGhost(): void {
  if (!ghost || ghost.isDestroyed()) {
    ghost = createGhostWindow();
    ghostReady = false;
  }
}

/** ゴーストウィンドウを表示する。すでに表示中なら内容だけ差し替える。 */
export function startDragGhost(options: DragGhostOptions): void {
  if (!normalize(options)) return;
  prewarmDragGhost();
  const win = ghost;
  if (!win || win.isDestroyed()) return;
  if (!ghostReady) {
    pendingOptions = options;
    return;
  }
  showGhost(win, options);
}

/** ゴーストを隠す（何度呼んでも安全）。次のドラッグで再利用する。 */
export function endDragGhost(): void {
  if (moveTimer) traceDrag('main:ghost-hide');
  clearTimers();
  pendingOptions = null;
  if (ghost && !ghost.isDestroyed() && ghost.isVisible()) ghost.hide();
}

/** ゴーストウィンドウを破棄する（アプリ終了時用）。 */
export function disposeDragGhost(): void {
  clearTimers();
  pendingOptions = null;
  ghostReady = false;
  if (ghost && !ghost.isDestroyed()) ghost.destroy();
  ghost = null;
}
