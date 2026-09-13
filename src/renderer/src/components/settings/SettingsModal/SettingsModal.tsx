import { Check, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { findMissingFontFamilies } from '#renderer/lib/font-availability';
import { type FontSettings } from '#renderer/lib/fonts';
import { getEnabledThemes } from '#renderer/plugins';
import { type SyncStatus } from '#preload/index.d';
import { Button } from '../../ui/Button';
import { FontInput } from '../../ui/FontInput';
import { PluginManager } from '../PluginManager';

interface Props {
  open: boolean;
  onClose: () => void;
  themeId: string;
  onSelectTheme: (id: string) => void;
  fontSettings: FontSettings;
  onChangeFontSettings: (settings: FontSettings) => void;
  tursoDatabaseUrl: string;
  tursoToken: string;
  onChangeSync: (
    partial: Partial<{ tursoDatabaseUrl: string; tursoToken: string }>,
  ) => void;
  syncStatus: SyncStatus;
  onSyncNow: () => void;
}

const inputClass =
  'w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 text-sm text-app-text-primary transition-colors outline-none hover:border-app-accent focus:border-app-accent';

export const SettingsModal = ({
  open,
  onClose,
  themeId,
  onSelectTheme,
  fontSettings,
  onChangeFontSettings,
  tursoDatabaseUrl,
  tursoToken,
  onChangeSync,
  syncStatus,
  onSyncNow,
}: Props) => {
  const [themes, setThemes] = useState(getEnabledThemes);
  const uiMissingFamilies = useMemo(
    () => findMissingFontFamilies(fontSettings.ui),
    [fontSettings.ui],
  );
  const editorMissingFamilies = useMemo(
    () => findMissingFontFamilies(fontSettings.editor),
    [fontSettings.editor],
  );

  useEffect(() => {
    if (open) {
      setThemes(getEnabledThemes());
    }
  }, [open]);

  const syncBadge = useMemo(() => {
    if (!syncStatus.configured) {
      return {
        dot: 'bg-app-border-strong',
        text: 'Not configured — notes stay local until a database URL and token are set.',
        disabled: true as boolean,
      };
    }
    if (syncStatus.mode === 'local') {
      return {
        dot: 'bg-amber-500',
        text: 'Local only — remote sync unavailable. Check your database URL and token.',
        disabled: true as boolean,
      };
    }
    if (!syncStatus.ok) {
      return {
        dot: 'bg-red-500',
        text: syncStatus.error
          ? `Sync failed: ${syncStatus.error}`
          : 'Sync failed. Check your database URL and token.',
        disabled: false as boolean,
      };
    }
    return {
      dot: 'bg-emerald-500',
      text: syncStatus.recovered
        ? 'Synced with Turso — the local replica was reset and re-synced from the cloud.'
        : 'Synced with Turso — local changes stay local until the next sync.',
      disabled: false as boolean,
    };
  }, [syncStatus]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="flex h-[92vh] w-[min(1100px,94vw)] flex-col overflow-hidden rounded-lg border border-app-border-strong bg-app-window shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="text-sm font-semibold text-app-text-primary">
            Settings
          </h2>
          <Button variant="icon" size="sm" onClick={onClose} title="Close">
            <X size={16} />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-app-text-muted">
            Theme
          </p>
          <div className="grid auto-rows-min grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {themes.map((theme) => {
              const isSelected = theme.manifest.id === themeId;
              return (
                <button
                  key={theme.manifest.id}
                  onClick={() => onSelectTheme(theme.manifest.id)}
                  className={`group flex items-center gap-3 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-app-accent bg-app-selection'
                      : 'border-app-border-strong bg-app-surface hover:border-app-accent'
                  }`}
                >
                  <div className="flex shrink-0 gap-1 rounded border border-app-border-strong p-1">
                    <span
                      className="h-5 w-5 rounded-sm"
                      style={{ backgroundColor: theme.manifest.preview.bg }}
                    />
                    <span
                      className="h-5 w-5 rounded-sm"
                      style={{
                        backgroundColor: theme.manifest.preview.surface,
                      }}
                    />
                    <span
                      className="h-5 w-5 rounded-sm"
                      style={{
                        backgroundColor: theme.manifest.preview.accent,
                      }}
                    />
                  </div>
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm text-app-text-primary">
                    {theme.manifest.name}
                    {isSelected && (
                      <Check size={14} className="shrink-0 text-app-accent" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <PluginManager
            activeThemeId={themeId}
            onPluginsChanged={() => setThemes(getEnabledThemes())}
          />

          <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
            Font
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-app-text-secondary">
                UI Font
              </label>
              <FontInput
                value={fontSettings.ui}
                placeholder={'"Hiragino Sans", "Yu Gothic", sans-serif'}
                missingFamilies={uiMissingFamilies}
                onChange={(ui) => onChangeFontSettings({ ...fontSettings, ui })}
              />
              <span
                className="text-sm text-app-text-primary"
                style={{ fontFamily: 'var(--app-font-ui)' }}
              >
                Aa あア亜
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-app-text-secondary">
                Editor / Preview Font
              </label>
              <FontInput
                value={fontSettings.editor}
                placeholder={'"SF Mono", Menlo, monospace'}
                missingFamilies={editorMissingFamilies}
                onChange={(editor) =>
                  onChangeFontSettings({ ...fontSettings, editor })
                }
              />
              <span
                className="text-sm text-app-text-primary"
                style={{ fontFamily: 'var(--app-font-editor)' }}
              >
                Aa あア亜 0123
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-app-text-secondary">
                Editor / Preview Font Size (px)
              </label>
              <input
                type="number"
                min={6}
                max={120}
                value={fontSettings.size}
                onChange={(e) => {
                  const size = e.target.valueAsNumber;
                  if (Number.isFinite(size)) {
                    onChangeFontSettings({
                      ...fontSettings,
                      size,
                    });
                  }
                }}
                className={inputClass}
              />
              <span className="text-sm text-app-text-primary">
                {fontSettings.size}px
              </span>
            </div>
          </div>
          <p className="mt-3 text-xs text-app-text-muted">
            Enter any font name or a comma-separated font family stack (e.g.{' '}
            {'"'}JetBrains Mono{'"'}, {'"'}Hiragino Sans{'"'}, monospace).
            Missing fonts automatically fall back to the next available family
            and are flagged below each field. The editor font and size apply to
            both the editor pane and the markdown preview, including code
            blocks.
          </p>

          <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
            Sync
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-app-text-secondary">
                Turso Database URL
              </label>
              <input
                type="text"
                placeholder="libsql://your-db.turso.io"
                value={tursoDatabaseUrl}
                onChange={(e) =>
                  onChangeSync({ tursoDatabaseUrl: e.target.value })
                }
                className={inputClass}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-app-text-secondary">
                Turso Auth Token
              </label>
              <input
                type="password"
                placeholder="Token"
                value={tursoToken}
                onChange={(e) => onChangeSync({ tursoToken: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-app-border-strong bg-app-surface px-3 py-2">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${syncBadge.dot}`}
              />
              <span className="min-w-0 truncate text-app-text-secondary">
                {syncBadge.text}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={onSyncNow}
              disabled={syncBadge.disabled}
              title="Sync now"
            >
              Sync now
            </Button>
          </div>
          <p className="mt-3 text-xs text-app-text-muted">
            Notes are stored in a local SQLite database and synced as an
            embedded replica when a Turso database URL and auth token are
            provided. Saving settings with a URL or token reconnects
            immediately; changes stay local until the next sync.
          </p>
        </div>
      </div>
    </div>
  );
};
