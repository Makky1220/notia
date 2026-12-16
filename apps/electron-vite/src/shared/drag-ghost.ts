/**
 * ドラッグ中にカーソルを追従させる専用ゴーストウィンドウの共有定義。
 *
 * HTML5 のネイティブドラッグ画像は macOS でカーソルより遅れて追従することが
 * あるため、メインプロセスがカーソル位置を毎フレーム読んで透明ウィンドウを
 * 動かす。ここには Electron に依存しない純粋な値だけを置く。
 */

export interface DragGhostOptions {
  /** ゴーストとして表示する PNG の data URL。 */
  iconDataUrl: string;
  /** 論理サイズ（CSS px）。 */
  width: number;
  height: number;
  /** ゴースト内のカーソル位置（CSS px）。 */
  offsetX: number;
  offsetY: number;
}

/** 1×1 の透明 PNG。まだ画像が届いていない間のプレースホルダ。 */
export const GHOST_PLACEHOLDER_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** `data:image/png;base64,...` だけを受け付ける（IPC 入力の検証）。 */
export function isPngDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)
  );
}

/** ゴーストウィンドウに読み込む最小の HTML。背景は透明のまま。 */
export function dragGhostHtml(iconDataUrl: string): string {
  return [
    '<!doctype html>',
    '<html><head><meta charset="utf-8">',
    '<style>',
    'html,body{margin:0;padding:0;background:transparent;overflow:hidden;}',
    'img{display:block;width:100%;height:100%;-webkit-user-drag:none;}',
    '</style></head>',
    `<body><img id="ghost" src="${iconDataUrl}" alt=""></body></html>`,
  ].join('');
}
