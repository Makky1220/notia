import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '../Button';
import { filterCommands, moveSelection } from './command-palette';

export interface Command {
  /** 安定したコマンド識別子。 */
  id: string;
  /** 一覧に表示する人間可読のラベル。 */
  label: string;
  /** ラベルの下に表示する補足説明。 */
  description?: string;
  /** 正規化済みショートカット文字列（例: "mod+p"）。undefined のとき未割り当て。 */
  keybinding?: string;
}

export interface CommandPaletteProps {
  /** モーダルが開いているかどうか */
  isOpen: boolean;
  /** 閉じるコールバック */
  onClose: () => void;
  /** 表示するコマンド一覧 */
  commands: Command[];
  /** コマンド選択時のコールバック。親がハンドラ実行後にパレットを閉じる。 */
  onSelect: (command: Command) => void;
  /** モーダル表示時に入力欄にフォーカスを当てる用のフォーカスリクエスト */
  focusRequest?: number;
}

const EMPTY_STATE_LABEL = 'コマンドが見つかりません';

export function CommandPalette({
  isOpen,
  onClose,
  commands,
  onSelect,
  focusRequest,
}: CommandPaletteProps) {
  const [filter, setFilter] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  // フィルタ済みコマンド。ラベル / 説明 / ショートカットの部分一致（大小文字不問）。
  const filteredCommands = useMemo(
    () => filterCommands(commands, filter),
    [commands, filter],
  );

  // モーダルが開いたときの処理
  useEffect(() => {
    if (!isOpen) return;
    setFilter('');
    setSelectedIndex(0);
    // 次のティックでフィルタ入力にフォーカス
    setTimeout(() => {
      filterInputRef.current?.focus();
    }, 0);
  }, [isOpen, focusRequest]);

  // キーボードナビゲーション
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) return;

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) =>
            moveSelection(prev, filteredCommands.length, 'ArrowDown'),
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) =>
            moveSelection(prev, filteredCommands.length, 'ArrowUp'),
          );
          break;
        case 'Enter':
          e.preventDefault();
          const selected = filteredCommands[selectedIndex];
          if (selected) onSelect(selected);
          break;
        default:
          break;
      }
    },
    [isOpen, filteredCommands, selectedIndex, onClose, onSelect],
  );

  // リスト要素へのスクロール
  useEffect(() => {
    if (!listRef.current) return;
    const selected = listRef.current.querySelector('[data-selected="true"]');
    if (selected) {
      selected.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, filteredCommands]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="コマンドパレット"
    >
      <div className="w-[min(560px,92vw)] max-h-[80vh] rounded-xl border border-app-border bg-app-window shadow-[var(--app-shadow-lg)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="text-base font-semibold text-app-text-primary">
            コマンドパレット
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="閉じる"
            className="text-app-text-secondary hover:text-app-text-primary"
          >
            ✕
          </Button>
        </div>

        {/* Filter input */}
        <div className="border-b border-app-border px-3 py-2">
          <input
            ref={filterInputRef}
            type="text"
            placeholder="コマンドを検索…"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setSelectedIndex(0);
            }}
            className="w-full rounded-md border border-app-border bg-app-bg-secondary px-3 py-2 text-sm text-app-text-primary placeholder:text-app-text-muted focus:outline-none focus:ring-1 focus:ring-app-accent"
            aria-label="コマンド検索"
          />
        </div>

        {/* Command list */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto p-2"
          role="listbox"
          aria-label="コマンド一覧"
        >
          {filteredCommands.length === 0 && (
            <div className="flex items-center justify-center h-full text-app-text-muted text-sm">
              {EMPTY_STATE_LABEL}
            </div>
          )}
          {filteredCommands.map((command, index) => (
            <div
              key={command.id}
              role="option"
              aria-selected={index === selectedIndex}
              data-selected={index === selectedIndex}
              onClick={() => onSelect(command)}
              onMouseEnter={() => setSelectedIndex(index)}
              className={`relative flex items-start gap-3 rounded-lg p-3 transition-colors ${
                index === selectedIndex
                  ? 'bg-app-accent/10 border border-app-accent/30'
                  : 'hover:bg-app-bg-secondary'
              }`}
              tabIndex={-1}
            >
              {/* Selection indicator */}
              <div
                className={`flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center ${
                  index === selectedIndex
                    ? 'border-app-accent bg-app-accent/20 text-app-accent'
                    : 'border-app-border text-transparent'
                }`}
              >
                {index === selectedIndex && '✓'}
              </div>

              {/* Command content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium truncate text-app-text-primary">
                    {command.label}
                  </span>
                  {command.keybinding && (
                    <kbd className="px-1.5 py-0.5 rounded bg-app-bg-secondary border border-app-border font-mono text-xs text-app-text-muted">
                      {command.keybinding}
                    </kbd>
                  )}
                </div>
                {command.description && (
                  <div className="mt-0.5 text-sm text-app-text-secondary line-clamp-2">
                    {command.description}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="border-t border-app-border px-4 py-2 flex items-center justify-between text-xs text-app-text-muted">
          <span>
            {filteredCommands.length}/{commands.length} 件のコマンド
          </span>
          <kbd className="px-1.5 py-0.5 rounded bg-app-bg-secondary border border-app-border font-mono">
            Esc
          </kbd>{' '}
          キャンセル
        </div>
      </div>
    </div>
  );
}
