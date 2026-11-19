/**
 * vault の外部変更（ファイル監視）を、開いているノートへ反映してよいかを
 * 判定する。
 *
 * アプリ自身の保存も監視イベントとして返ってくるため、ディスク内容と
 * エディタ内容を突き合わせて「保存エコー」と「外部編集」を区別する。
 * 未保存の編集があるときにディスク内容で置き換えると、入力中の文字が
 * 消えて保存ループに陥るので、その場合は何もしない。
 */

/** 判定結果。 */
export type ExternalContentAction =
  /** 保存エコー。反映せず、保存基準だけ更新する。 */
  | 'sync-baseline'
  /** 外部編集。エディタへ反映してよい。 */
  | 'apply'
  /** 未保存の編集がある。エディタを壊さないため無視する。 */
  | 'ignore';

export interface ExternalContentInput {
  /** エディタが現在表示している内容。 */
  current: string;
  /** 最後に保存へ成功した（＝ディスクと一致しているはずの）内容。 */
  lastSaved: string;
  /** ディスクから読み直した内容。 */
  disk: string;
}

/** 外部変更の扱いを決める。 */
export function externalContentAction(
  input: ExternalContentInput,
): ExternalContentAction {
  const { current, lastSaved, disk } = input;
  if (disk === current) return 'sync-baseline';
  if (current !== lastSaved) return 'ignore';
  return 'apply';
}
