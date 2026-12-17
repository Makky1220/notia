import { BrowserWindow, screen } from 'electron';

import {
  dragGhostHtml,
  GHOST_PLACEHOLDER_PNG,
  isPngDataUrl,
  type DragGhostOptions,
} from '#shared/drag-ghost';

/**
 * macOS のネイティブドラッグ中、既存ウィンドウに対する `setPosition` は
 * 画面上の位置へすぐ反映されず、ゴーストが数秒遅れて追従することがある。
 * そこで画面全体を覆う透明・クリック透過・最前面のウィンドウを 1 枚用意し、
 * そのウィンドウ自体は動かさず、中のゴースト要素だけを CSS transform で
 * 動かす。要素の描画更新はドラッグループに阻害されないため、カーソルへ
 * 即時に追従する。
 *
 * ウィンドウはドラッグ中に新規作成すると OS のドラッグを乱すことがあるため、
 * 起動時に 1 枚だけ作り（`prewarmDragGhost`）、以降は再利用する。
 */

const CURSOR_POLL_MS = 8;
const MAX_LIFETIME_MS = 60_000;
const MAX_GHOST_SIZE = 4000;
/**
 * カーソルからゴーストの左上までの余白。
 *
 * カーソルがゴーストの上に乗ると、macOS は最前面のこのウィンドウを
 * ドロップ先として扱い、下にあるターミナルなどへドロップが届かなくなる
 * （ドロップがゴーストの消滅まで遅れる）。ゴーストをカーソルの右下へ
 * ずらして、カーソルが絶対にゴースト内に入らないようにする。
 */
const GHOST_CURSOR_GAP = 12;

interface OverlayBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

let ghost: BrowserWindow | null = null;
let ghostReady = false;
/** `did-finish-load` 前に来たドラッグ開始要求（初回のみ）。 */
let pendingOptions: DragGhostOptions | null = null;
let moveTimer: NodeJS.Timeout | null = null;
let lifetimeTimer: NodeJS.Timeout | null = null;
let overlayBounds: OverlayBounds = { x: 0, y: 0, width: 1, height: 1 };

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

/** 全ディスプレイを覆う矩形（DIP・仮想スクリーン座標）。 */
function currentOverlayBounds(): OverlayBounds {
  const displays = screen.getAllDisplays();
  if (displays.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { bounds } of displays) {
    minX = Math.min(minX, bounds.x);
    minY = Math.min(minY, bounds.y);
    maxX = Math.max(maxX, bounds.x + bounds.width);
    maxY = Math.max(maxY, bounds.y + bounds.height);
  }
  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(1, Math.round(maxX - minX)),
    height: Math.max(1, Math.round(maxY - minY)),
  };
}

function sameBounds(a: OverlayBounds, b: OverlayBounds): boolean {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

/**
 * ディスプレイ構成が変わっていたらオーバーレイを合わせ直す。
 * ドラッグ開始前（非表示中）に呼ぶので、ウィンドウ移動の遅延は影響しない。
 */
function syncOverlayBounds(win: BrowserWindow): void {
  const next = currentOverlayBounds();
  if (sameBounds(next, overlayBounds)) return;
  overlayBounds = next;
  win.setBounds(next, false);
}

function ghostPosition(point: { x: number; y: number }): {
  x: number;
  y: number;
} {
  return {
    x: point.x - overlayBounds.x + GHOST_CURSOR_GAP,
    y: point.y - overlayBounds.y + GHOST_CURSOR_GAP,
  };
}

function applyGhostContent(
  win: BrowserWindow,
  options: { iconDataUrl: string; width: number; height: number },
  position: { x: number; y: number },
): void {
  // 画像の base64 文字列は引用符を含まないので JSON 埋め込みで安全。
  const script = `(function(){var img=document.getElementById('ghost');if(!img)return;img.style.width=${options.width}px;img.style.height=${options.height}px;img.style.transform='translate3d(${position.x}px,${position.y}px,0)';img.src=${JSON.stringify(
    options.iconDataUrl,
  )};})()`;
  void win.webContents.executeJavaScript(script, true).catch(() => undefined);
}

function moveGhostToCursor(): void {
  if (!ghost || ghost.isDestroyed()) return;
  const position = ghostPosition(screen.getCursorScreenPoint());
  const script = `(function(){var img=document.getElementById('ghost');if(!img)return;img.style.transform='translate3d(${position.x}px,${position.y}px,0)';})()`;
  void ghost.webContents.executeJavaScript(script, true).catch(() => undefined);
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
  overlayBounds = currentOverlayBounds();
  const win = new BrowserWindow({
    x: overlayBounds.x,
    y: overlayBounds.y,
    width: overlayBounds.width,
    height: overlayBounds.height,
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
  // macOS では `setVisibleOnAllWorkspaces` が既定でプロセスタイプを
  // UIElementApplication へ変換し（Dock からアイコンが一時的に消える）、
  // `skipTransformProcessType: true` で変換をスキップして Dock に残す。
  win.setVisibleOnAllWorkspaces(true, {
    visibleOnFullScreen: true,
    skipTransformProcessType: true,
  });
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
  syncOverlayBounds(win);

  const position = ghostPosition(screen.getCursorScreenPoint());
  applyGhostContent(win, size, position);
  if (!win.isVisible()) win.showInactive();
  moveTimer = setInterval(moveGhostToCursor, CURSOR_POLL_MS);
  // dragend が届かない場合でも、ゴーストが残り続けないようにする。
  lifetimeTimer = setTimeout(() => {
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
