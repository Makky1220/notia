/**
 * サイドバーのノートをドラッグしたときの転送データ。
 *
 * ノートは vault 内の `.md` ファイルなので、ターミナルや他アプリへ
 * ドロップしたときにそのまま使える **絶対パス** を `text/plain` に載せる。
 * Finder などファイル受け取り側のために `text/uri-list` も併記する。
 *
 * ドラッグ中の見た目はブラウザ標準のドラッグ画像に任せる。独自のゴーストを
 * 作ると dragstart のたびにレイアウト・描画・スナップショット生成が走り、
 * ドラッグ開始が遅れるため。
 */

/** サイドバー内でフォルダへの移動判定に使う独自 MIME タイプ。 */
export const NOTE_DRAG_MIME = 'application/x-notia-note';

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
 * `dragover` 中に読める `types` だけを調べ、アプリ内のノートドラッグかどうかを
 * 判定する（`getData` はドラッグ中には空を返すため使えない）。
 */
export function hasNoteDragData(dataTransfer: DataTransfer): boolean {
  return Array.from(dataTransfer.types ?? []).includes(NOTE_DRAG_MIME);
}

/** ドロップ時にノート id を取り出す。空・未設定なら `null`。 */
export function getNoteDragId(dataTransfer: DataTransfer): string | null {
  const id = dataTransfer.getData(NOTE_DRAG_MIME).trim();
  return id === '' ? null : id;
}

/**
 * `dragstart` で `dataTransfer` にノートのパスを書き込む。
 *
 * `setData` は `dragstart` ハンドラ内で同期的に呼ぶ必要があるため、
 * 呼び出し側は事前に取得したパスを渡すこと。`noteId` を渡すとアプリ内の
 * フォルダへのドロップで移動元ノートを識別できるよう独自 MIME にも載せる。
 */
export function setNoteDragData(
  dataTransfer: DataTransfer,
  text: string,
  noteId?: string,
): void {
  dataTransfer.setData('text/plain', text);
  if (isAbsolutePath(text)) {
    dataTransfer.setData('text/uri-list', toFileUri(text));
  }
  if (noteId) {
    dataTransfer.setData(NOTE_DRAG_MIME, noteId);
  }
  // アプリ内では move、外部アプリへは copy の両方を許可する。
  dataTransfer.effectAllowed = noteId ? 'copyMove' : 'copy';
}
