import { type Command } from './CommandPalette';

/** フィルタ文字列に基づきコマンド一覧を絞り込む（部分一致・大小文字不問）。 */
export function filterCommands(commands: Command[], filter: string): Command[] {
  const q = filter.toLowerCase();
  return commands.filter((command) =>
    [command.label, command.description, command.keybinding]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}

/** キーボードナビゲーション用の次の選択インデックスを計算する（境界でクランプ）。 */
export function moveSelection(
  current: number,
  length: number,
  key: string,
): number {
  if (length === 0) return 0;
  if (key === 'ArrowDown') return Math.min(current + 1, length - 1);
  if (key === 'ArrowUp') return Math.max(current - 1, 0);
  return current;
}
