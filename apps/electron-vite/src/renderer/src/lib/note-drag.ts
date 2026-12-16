/**
 * サイドバーのノートをドラッグしたときの転送データ。
 *
 * ノートは vault 内の `.md` ファイルなので、ターミナルや他アプリへ
 * ドロップしたときにそのまま使える **絶対パス** を `text/plain` に載せる。
 * Finder などファイル受け取り側のために `text/uri-list` も併記する。
 */

/** `getNotePaths()` が返す 1 件分。 */
export interface NotePathEntry {
  id: string;
  path: string;
}

/** ノート id → 絶対パスのマップを作る。 */
export function buildNotePathMap(
  entries: readonly NotePathEntry[],
): Map<string, string> {
  return new Map(entries.map((entry) => [entry.id, entry.path]));
}

/** POSIX / Windows ドライブ / UNC の絶対パスかどうか。 */
export function isAbsolutePath(value: string): boolean {
  return (
    value.startsWith('/') ||
    /^[A-Za-z]:[\\/]/.test(value) ||
    value.startsWith('\\\\')
  );
}

/** ドラッグで転送するテキスト。パスが無い場合だけタイトルへ落とす。 */
export function noteDragText(
  notePath: string | null | undefined,
  fallbackTitle: string,
): string {
  const trimmed = notePath?.trim();
  return trimmed ? trimmed : fallbackTitle;
}

/** 絶対パスを `file://` URI へ変換する（各セグメントを個別にエンコード）。 */
export function toFileUri(absPath: string): string {
  const unixPath = absPath.replace(/\\/g, '/');
  const withRoot = unixPath.startsWith('/') ? unixPath : `/${unixPath}`;
  const encoded = withRoot
    .split('/')
    .map((segment, index) => {
      // Windows のドライブ文字（`C:`）はエンコードしない。
      if (index === 1 && /^[A-Za-z]:$/.test(segment)) return segment;
      return encodeURIComponent(segment);
    })
    .join('/');
  return `file://${encoded}`;
}

/**
 * `dragstart` で `dataTransfer` にノートのパスを書き込む。
 *
 * `setData` は `dragstart` ハンドラ内で同期的に呼ぶ必要があるため、
 * 呼び出し側は事前に取得したパスを渡すこと。
 */
export function setNoteDragData(
  dataTransfer: DataTransfer,
  text: string,
): void {
  dataTransfer.setData('text/plain', text);
  if (isAbsolutePath(text)) {
    dataTransfer.setData('text/uri-list', toFileUri(text));
  }
  dataTransfer.effectAllowed = 'copy';
}

/** 半透明・無色の背景色ならフォールバックを使う（ゴーストが透明になりすぎないように）。 */
export function solidBackground(value: string, fallback: string): string {
  const normalized = value.replace(/\s+/g, '');
  if (
    !normalized ||
    normalized === 'transparent' ||
    /^rgba\([^)]*,0(?:\.0+)?\)$/.test(normalized)
  ) {
    return fallback;
  }
  return value;
}

/** 1×1 の透明 PNG（ネイティブのドラッグ画像を消すためだけに使う）。 */
const TRANSPARENT_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

let dragImageElement: HTMLImageElement | null = null;
let hiddenSource: HTMLElement | null = null;

/**
 * ネイティブのドラッグ画像を消す（専用ゴーストに置き換えるため）。
 *
 * `document` に繋がっていない要素を `setDragImage` に渡すと無視されることが
 * あるので、画面外に置いた 1×1 の透明画像を実際に DOM へ挿し込む。要素は
 * ドラッグが終わるまで残す必要がある（Chromium は後から画像を作る）。
 */
export function hideNativeDragImage(dataTransfer: DataTransfer): void {
  clearNativeDragImage();
  const img = document.createElement('img');
  img.setAttribute('data-drag-image', '');
  img.setAttribute('aria-hidden', 'true');
  img.src = TRANSPARENT_PNG;
  img.style.cssText =
    'position:fixed;top:-10px;left:-10px;width:1px;height:1px;opacity:0.01;pointer-events:none;';
  document.body.append(img);
  dataTransfer.setDragImage(img, 0, 0);
  dragImageElement = img;
}

/** `hideNativeDragImage` が挿した画像を片付ける。 */
export function clearNativeDragImage(): void {
  dragImageElement?.remove();
  dragImageElement = null;
}

/**
 * ドラッグ元の行を透明にする。
 *
 * `setDragImage` が無視される環境でも、Chromium は「要素の見た目」を撮って
 * ネイティブ画像にするため、元を透明にしておけば二重のゴーストが出ない。
 */
export function hideDragSource(element: HTMLElement): void {
  restoreDragSource();
  hiddenSource = element;
  element.style.opacity = '0';
}

/** 透明にしたドラッグ元を元へ戻す。 */
export function restoreDragSource(): void {
  hiddenSource?.style.removeProperty('opacity');
  hiddenSource = null;
}

/**
 * ゴースト内でカーソルが指す位置（ホットスポット）を求める。
 *
 * 一部の環境では `dragstart` の clientX/clientY が 0 になるため、その場合は
 * 行の中央を掴んだものとして扱い、カーソルから大きくズレないようにする。
 */
export function dragHotspot(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  if (clientX === 0 && clientY === 0) {
    return { x: rect.width / 2, y: rect.height / 2 };
  }
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  return {
    x: Math.min(Math.max(x, 0), rect.width),
    y: Math.min(Math.max(y, 0), rect.height),
  };
}

/**
 * 幅に収まるようテキストを省略記号付きで切り詰める。
 * `measure` を差し替えられるようにしてキャンバス無しでも検証できる。
 */
export function truncateToWidth(
  measure: (text: string) => number,
  text: string,
  maxWidth: number,
): string {
  if (measure(text) <= maxWidth) return text;
  const ellipsis = '…';
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(`${text.slice(0, mid)}${ellipsis}`) <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low > 0 ? `${text.slice(0, low)}${ellipsis}` : '';
}

interface GhostStyle {
  background: string;
  color: string;
  font: string;
}

/**
 * ゴーストウィンドウに表示するノート行の画像（PNG data URL）を作る。
 * キャンバスが使えない環境では null。
 */
export function createNoteDragImage(
  label: string,
  width: number,
  height: number,
  style: GhostStyle,
): string | null {
  const canvas = document.createElement('canvas');
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);

  ctx.fillStyle = style.background;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 6);
  ctx.fill();

  ctx.fillStyle = style.color;
  ctx.font = style.font;
  ctx.textBaseline = 'middle';
  const padding = 10;
  const text = truncateToWidth(
    (value) => ctx.measureText(value).width,
    label,
    Math.max(0, width - padding * 2),
  );
  ctx.fillText(text, padding, height / 2);

  return canvas.toDataURL('image/png');
}

const GHOST_WATCHDOG_MS = 1200;
const GHOST_WATCHDOG_TICK_MS = 250;

let ghostActive = false;
let ghostWatchdog: number | null = null;
let lastDragActivity = 0;

function markDragActivity(): void {
  lastDragActivity = Date.now();
}

function checkGhostWatchdog(): void {
  if (!ghostActive) return;
  // ウィンドウがまだアクティブなら、カーソルが他アプリの上にあってもドラッグは
  // 続いている（macOS ではドロップするまで元ウィンドウが key のまま）。この間は
  // DOM の `drag` が発火しないので、ここで消してはいけない。
  if (document.hasFocus()) return;
  // フォーカスを失っていて `drag` も止まっている = 他アプリへドロップ済み。
  if (Date.now() - lastDragActivity > GHOST_WATCHDOG_MS) {
    endNoteDragGhost();
  }
}

/** カーソル追従ゴーストを開始する。ネイティブ画像は別途隠すこと。 */
export function startNoteDragGhost(options: {
  iconDataUrl: string;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}): void {
  const api = window.api;
  if (!api?.startDragGhost) return;
  ghostActive = true;
  lastDragActivity = Date.now();
  api.startDragGhost(options);
  document.addEventListener('drag', markDragActivity, true);
  document.addEventListener('dragover', markDragActivity, true);
  document.addEventListener('dragend', endNoteDragGhost, true);
  document.addEventListener('drop', endNoteDragGhost, true);
  window.addEventListener('blur', endNoteDragGhost);
  ghostWatchdog = window.setInterval(
    checkGhostWatchdog,
    GHOST_WATCHDOG_TICK_MS,
  );
}

/** カーソル追従ゴーストを終了する（何度呼んでも安全）。 */
export function endNoteDragGhost(): void {
  // ゴーストが起動していなくても、隠したものは必ず元に戻す。
  restoreDragSource();
  clearNativeDragImage();
  if (!ghostActive) return;
  ghostActive = false;
  if (ghostWatchdog !== null) {
    window.clearInterval(ghostWatchdog);
    ghostWatchdog = null;
  }
  document.removeEventListener('drag', markDragActivity, true);
  document.removeEventListener('dragover', markDragActivity, true);
  document.removeEventListener('dragend', endNoteDragGhost, true);
  document.removeEventListener('drop', endNoteDragGhost, true);
  window.removeEventListener('blur', endNoteDragGhost);
  window.api?.endDragGhost?.();
}
