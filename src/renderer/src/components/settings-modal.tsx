import { Check, X } from 'lucide-react';

import { THEMES } from '#renderer/lib/themes';

interface Props {
  open: boolean;
  onClose: () => void;
  themeId: string;
  onSelectTheme: (id: string) => void;
}

const SettingsModal = ({ open, onClose, themeId, onSelectTheme }: Props) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-[min(560px,90vw)] flex-col overflow-hidden rounded-lg border border-app-border-strong bg-app-window shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="text-sm font-semibold text-app-text-primary">
            Settings
          </h2>
          <button
            onClick={onClose}
            className="rounded p-1 text-app-text-muted transition-colors hover:bg-app-hover-strong hover:text-app-text-primary"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-app-text-muted">
            Theme
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {THEMES.map((theme) => {
              const isSelected = theme.id === themeId;
              return (
                <button
                  key={theme.id}
                  onClick={() => onSelectTheme(theme.id)}
                  className={`group flex items-center gap-3 rounded-md border p-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-app-accent bg-app-selection'
                      : 'border-app-border-strong bg-app-surface hover:border-app-accent'
                  }`}
                >
                  <div className="flex shrink-0 gap-1 rounded border border-app-border-strong p-1.5">
                    <span
                      className="h-6 w-6 rounded-sm"
                      style={{ backgroundColor: theme.preview.bg }}
                    />
                    <span
                      className="h-6 w-6 rounded-sm"
                      style={{ backgroundColor: theme.preview.surface }}
                    />
                    <span
                      className="h-6 w-6 rounded-sm"
                      style={{ backgroundColor: theme.preview.accent }}
                    />
                  </div>
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm text-app-text-primary">
                    {theme.name}
                    {isSelected && (
                      <Check size={14} className="shrink-0 text-app-accent" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
