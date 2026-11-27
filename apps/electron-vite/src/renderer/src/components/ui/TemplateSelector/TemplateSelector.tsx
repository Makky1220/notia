import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type TemplateMeta } from '#preload/index.d';
import { Button } from '@note-app/ui';
import { BUILTIN_TEMPLATES } from '../../../templates';

export interface TemplateSelectorProps {
  /** テンプレート一覧 */
  templates: TemplateMeta[];
  /** 開いているかどうか */
  isOpen: boolean;
  /** 閉じるコールバック */
  onClose: () => void;
  /** テンプレート選択時のコールバック */
  onSelect: (template: TemplateMeta | null) => void;
  /** フォーカスリクエスト（モーダル表示時に入力欄にフォーカスを当てる用） */
  focusRequest?: number;
}

const MAX_PREVIEW_LENGTH = 200;

export function TemplateSelector({
  templates,
  isOpen,
  onClose,
  onSelect,
  focusRequest,
}: TemplateSelectorProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filter, setFilter] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  // フィルタ済みテンプレート（"Blank note" を常に最初に表示）
  const filteredTemplates = useMemo(() => {
    const blankTemplate: TemplateMeta = {
      name: 'Blank note',
      filename: '',
      content: '',
    };
    const filtered = templates.filter((t) =>
      t.name.toLowerCase().includes(filter.toLowerCase()),
    );
    return [blankTemplate, ...filtered];
  }, [templates, filter]);

  // モーダルが開いたときの処理
  useEffect(() => {
    if (!isOpen) return;
    setSelectedIndex(0);
    setFilter('');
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
            Math.min(prev + 1, filteredTemplates.length - 1),
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case 'Enter':
          e.preventDefault();
          onSelect(filteredTemplates[selectedIndex] || null);
          break;
        default:
          break;
      }
    },
    [isOpen, filteredTemplates, selectedIndex, onClose, onSelect],
  );

  // リスト要素へのスクロール
  useEffect(() => {
    if (!listRef.current) return;
    const selected = listRef.current.querySelector('[data-selected="true"]');
    if (selected) {
      selected.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, filteredTemplates]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label="テンプレートを選択"
    >
      <div className="w-[min(560px,92vw)] max-h-[80vh] rounded-xl border border-app-border bg-app-window shadow-[var(--app-shadow-lg)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="text-base font-semibold text-app-text-primary">
            新規ノートを作成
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
            placeholder="テンプレートを検索…"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setSelectedIndex(0);
            }}
            className="w-full rounded-md border border-app-border bg-app-bg-secondary px-3 py-2 text-sm text-app-text-primary placeholder:text-app-text-muted focus:outline-none focus:ring-1 focus:ring-app-accent"
            aria-label="テンプレート検索"
          />
        </div>

        {/* Template list */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto p-2"
          role="listbox"
          aria-label="テンプレート一覧"
        >
          {filteredTemplates.length === 0 && (
            <div className="flex items-center justify-center h-full text-app-text-muted text-sm">
              テンプレートが見つかりません
            </div>
          )}
          {filteredTemplates.map((template, index) => (
            <div
              key={template.filename || 'blank'}
              role="option"
              aria-selected={index === selectedIndex}
              data-selected={index === selectedIndex}
              onClick={() => onSelect(template)}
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

              {/* Template content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-medium truncate ${
                      template.filename === ''
                        ? 'text-app-text-primary'
                        : 'text-app-text-primary'
                    }`}
                  >
                    {template.name}
                  </span>
                  {template.filename === '' ? (
                    <span className="text-xs px-1.5 py-0.5 rounded text-app-text-muted bg-app-bg-secondary">
                      空のノート
                    </span>
                  ) : (
                    BUILTIN_TEMPLATES.some(
                      (t) => t.filename === template.filename,
                    ) && (
                      <span className="text-xs px-1.5 py-0.5 rounded text-app-text-primary bg-app-accent/10 border border-app-accent/20">
                        組込み
                      </span>
                    )
                  )}
                </div>
                {template.content && (
                  <div className="mt-1 text-sm text-app-text-secondary line-clamp-3 font-mono whitespace-pre-wrap">
                    {template.content.slice(0, MAX_PREVIEW_LENGTH)}
                    {template.content.length > MAX_PREVIEW_LENGTH && '…'}
                  </div>
                )}
                {!template.content && template.filename !== '' && (
                  <div className="mt-1 text-sm text-app-text-muted">
                    (空のテンプレート)
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="border-t border-app-border px-4 py-2 flex items-center justify-between text-xs text-app-text-muted">
          <span>
            テンプレートは{' '}
            <code className="font-mono bg-app-bg-secondary px-1 rounded">
              .note-app/templates/
            </code>
            に{' '}
            <code className="font-mono bg-app-bg-secondary px-1 rounded">
              .md
            </code>
            ファイルとして保存してください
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
