/** タイトル未入力のノートを一覧系 UI で表示するときのラベル。 */
export const UNTITLED_LABEL = 'Untitled';

/**
 * ノートのタイトルを表示用に整形する。
 *
 * 新規ノートは空タイトルで作成されるため、一覧 UI は
 * {@link UNTITLED_LABEL} にフォールバックさせる。
 * 入力欄や検索など生タイトルを参照する場所では使わないこと。
 */
export function displayNoteTitle(title: string | null | undefined): string {
  return title?.trim() || UNTITLED_LABEL;
}
