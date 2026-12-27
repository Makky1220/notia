import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { findMissingFontFamilies } from '#renderer/lib/font-availability';
import { type FontSettings } from '#renderer/lib/fonts';
import { createTranslator } from '#renderer/lib/i18n';
import { getDictionary } from '#renderer/locales';
import { type Locale } from '#shared/locale';
import type { UpdateStatus } from '#shared/update-status';
import {
  BUILTIN_THEMES,
  type BuiltinTheme,
} from '#renderer/lib/builtin-themes';
import {
  DEFAULT_GRAPH_SETTINGS,
  type GraphSettings as GraphSettingsValue,
} from '#shared/graph-settings';
import { Button, FontInput } from '@notia/ui';
import { GraphSettings } from '../GraphSettings';
import { KeymapSettings } from '../KeymapSettings';

interface Props {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  onChangeLocale: (next: Locale) => void;
  themeId: string;
  onSelectTheme: (id: string) => void;
  fontSettings: FontSettings;
  onChangeFontSettings: (settings: FontSettings) => void;
  /** 透過背景（macOS vibrancy / Windows acrylic）が有効か。 */
  transparentBackground: boolean;
  onChangeTransparentBackground: (enabled: boolean) => void;
  /** エディタのライブプレビューが有効か。 */
  livePreview: boolean;
  onChangeLivePreview: (enabled: boolean) => void;
  /** Vim モードが有効か。 */
  vimMode: boolean;
  onChangeVimMode: (enabled: boolean) => void;
  /** 実行中のプラットフォーム（透過の対応可否判定に使う）。 */
  platform: NodeJS.Platform;
  keymapOverrides?: Record<string, string>;
  onChangeKeymap?: (next: Record<string, string>) => void;
  onKeymapCaptureChange?: (capturing: boolean) => void;
  /** グラフビューの力学パラメータ（リンク距離・中心引力）。 */
  graphSettings?: GraphSettingsValue;
  onChangeGraphSettings?: (next: GraphSettingsValue) => void;
  vaultPath: string | null;
  /** Whether system git is available (auto-commit enabled). */
  gitEnabled: boolean;
  onChooseVault: () => void;
  /** 現在のアプリバージョン。 */
  currentVersion: string;
  /** アップデート状態（null のときは未チェック）。 */
  updateStatus: UpdateStatus | null;
  /** アップデートチェック中か。 */
  isCheckingForUpdates: boolean;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
  /** 別ウィンドウ（スタンドアロン）モード。true のときバックドロップを省略し
   *  モーダルカードをウィンドウいっぱいに広げる。 */
  standalone?: boolean;
}

type SettingsSection =
  | 'general'
  | 'appearance'
  | 'editor'
  | 'graph'
  | 'keybindings';

const inputClass =
  'w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 text-sm text-app-text-primary transition-colors outline-none hover:border-app-accent focus:border-app-accent';

export const SettingsModal = ({
  open,
  onClose,
  locale,
  onChangeLocale,
  themeId,
  onSelectTheme,
  fontSettings,
  onChangeFontSettings,
  transparentBackground,
  onChangeTransparentBackground,
  livePreview,
  onChangeLivePreview,
  vimMode,
  onChangeVimMode,
  platform,
  keymapOverrides = {},
  onChangeKeymap = () => {},
  onKeymapCaptureChange = () => {},
  graphSettings = DEFAULT_GRAPH_SETTINGS,
  onChangeGraphSettings = () => {},
  vaultPath,
  gitEnabled,
  onChooseVault,
  currentVersion,
  updateStatus,
  isCheckingForUpdates,
  onCheckForUpdates,
  onInstallUpdate,
  standalone = false,
}: Props) => {
  const { t } = createTranslator(locale, getDictionary(locale));
  const [themes] = useState<readonly BuiltinTheme[]>(BUILTIN_THEMES);
  const [activeSection, setActiveSection] =
    useState<SettingsSection>('general');
  const sections = useMemo<{ id: SettingsSection; label: string }[]>(
    () => [
      { id: 'general', label: t('settings.section.general') },
      { id: 'appearance', label: t('settings.section.appearance') },
      { id: 'editor', label: t('settings.section.editor') },
      { id: 'graph', label: t('settings.section.graph') },
      { id: 'keybindings', label: t('settings.section.keybindings') },
    ],
    [t],
  );
  // 透過背景は macOS (vibrancy) と Windows (acrylic) のみ対応。
  const transparencySupported = platform === 'darwin' || platform === 'win32';
  const uiMissingFamilies = useMemo(
    () => findMissingFontFamilies(fontSettings.ui),
    [fontSettings.ui],
  );
  const editorMissingFamilies = useMemo(
    () => findMissingFontFamilies(fontSettings.editor),
    [fontSettings.editor],
  );

  if (!open) return null;

  const cardClass =
    'flex flex-col overflow-hidden rounded-xl border border-app-border bg-app-window shadow-[var(--app-shadow-lg)]';

  return (
    <div
      className={
        standalone
          ? 'flex h-screen w-screen'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black'
      }
      onClick={onClose}
    >
      <div
        className={
          standalone
            ? `${cardClass} h-full w-full`
            : `${cardClass} h-[92vh] w-[min(1100px,94vw)]`
        }
        onClick={(e) => e.stopPropagation()}
      >
        {standalone && platform === 'darwin' ? (
          // macOS の traffic light ボタン（ウィンドウコントロール）と重ならないよう
          // 上部に空のヘッダー領域を設ける。
          <div className="h-6 w-full" />
        ) : standalone ? (
          <div className="h-4 w-full" />
        ) : (
          <div className="flex shrink-0 items-center justify-between border-b border-app-border px-4 py-3">
            <Button variant="icon" size="sm" onClick={onClose} title="Close">
              <X size={16} />
            </Button>
          </div>
        )}
        <div className="flex flex-1 overflow-hidden">
          <aside className="w-40 shrink-0 border-r border-app-border p-2">
            {sections.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className="block w-full rounded-md px-2 py-1.5 text-left text-sm text-app-text-primary hover:bg-app-hover"
              >
                {s.label}
              </button>
            ))}
          </aside>
          <div className="flex-1 overflow-y-auto p-4">
            {activeSection === 'general' && (
              <div>
                <p className="mb-3 text-xs font-medium uppercase tracking-wider text-app-text-muted">
                  {t('settings.vault.label')}
                </p>
                <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-app-border-strong bg-app-surface p-3">
                  <span
                    className={`min-w-0 flex-1 truncate font-mono text-xs ${
                      vaultPath
                        ? 'text-app-text-primary'
                        : 'text-app-text-muted'
                    }`}
                    title={vaultPath ?? undefined}
                  >
                    {vaultPath ?? t('settings.vault.noFolder')}
                  </span>
                  <Button variant="secondary" size="lg" onClick={onChooseVault}>
                    {t('settings.vault.button')}
                  </Button>
                </div>
                <div className="mb-3 rounded-md border border-app-border-strong bg-app-surface p-3">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="text-sm text-app-text-primary">
                      {t('settings.language')}
                    </span>
                    <select
                      value={locale}
                      onChange={(e) => onChangeLocale(e.target.value as Locale)}
                      className="rounded-md border border-app-border-strong bg-app-surface px-2 py-1 text-xs text-app-text-primary outline-none focus:border-app-accent"
                    >
                      <option value="ja">{t('settings.languageJa')}</option>
                      <option value="en">{t('settings.languageEn')}</option>
                    </select>
                  </div>
                </div>
                {vaultPath !== null && !gitEnabled && (
                  <div className="mb-3 rounded-md border border-app-border-strong bg-app-surface p-3 text-xs text-app-text-secondary">
                    {t('settings.vault.gitNotFound')}
                  </div>
                )}
                <div className="mb-3 rounded-md border border-app-border-strong bg-app-surface p-3">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="text-sm font-medium text-app-text-primary">
                      {t('settings.updates.label')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-end">
                    <div className="min-w-0">
                      <p className="text-xs text-app-text-muted">
                        {t('settings.updates.currentVersion')}
                      </p>
                      <p className="text-sm text-app-text-primary font-mono">
                        {currentVersion}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {isCheckingForUpdates ? (
                        <span className="text-xs text-app-text-muted">
                          {t('settings.updates.checking')}
                        </span>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={onCheckForUpdates}
                          disabled={isCheckingForUpdates}
                        >
                          {t('settings.updates.checkButton')}
                        </Button>
                      )}
                    </div>
                  </div>
                  {updateStatus && (
                    <div
                      className={`mt-2 rounded-md border px-3 py-2 text-xs ${
                        updateStatus.state === 'available'
                          ? 'border-app-accent bg-app-selection text-app-text-primary'
                          : updateStatus.state === 'error'
                            ? 'border-red-500/30 bg-red-500/10 text-red-500'
                            : 'border-app-border-strong bg-app-surface text-app-text-secondary'
                      }`}
                    >
                      {updateStatus.state === 'available'
                        ? t('settings.updates.available', {
                            version: String(updateStatus.version ?? ''),
                          })
                        : updateStatus.state === 'not-available'
                          ? t('settings.updates.notAvailable')
                          : updateStatus.state === 'downloaded'
                            ? t('settings.updates.downloaded')
                            : updateStatus.state === 'error'
                              ? t('settings.updates.error', {
                                  error: String(updateStatus.error ?? ''),
                                })
                              : t('settings.updates.checking')}
                    </div>
                  )}
                  {updateStatus?.state === 'downloaded' && (
                    <Button
                      size="sm"
                      onClick={onInstallUpdate}
                      className="mt-2 w-full"
                    >
                      {t('settings.updates.installButton')}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {activeSection === 'appearance' && (
              <div>
                <p className="mb-3 text-xs font-medium uppercase tracking-wider text-app-text-muted">
                  Appearance
                </p>
                <div className="grid auto-rows-min grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {themes.map((theme) => {
                    const isSelected = theme.id === themeId;
                    return (
                      <button
                        key={theme.id}
                        onClick={() => onSelectTheme(theme.id)}
                        className={`group flex items-center gap-3 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                          isSelected
                            ? 'border-app-accent bg-app-selection'
                            : 'border-app-border-strong bg-app-surface hover:border-app-accent'
                        }`}
                      >
                        <div className="flex shrink-0 gap-1 rounded border border-app-border-strong p-1">
                          <span
                            className="h-5 w-5 rounded-sm"
                            style={{ backgroundColor: theme.preview.bg }}
                          />
                          <span
                            className="h-5 w-5 rounded-sm"
                            style={{ backgroundColor: theme.preview.surface }}
                          />
                          <span
                            className="h-5 w-5 rounded-sm"
                            style={{ backgroundColor: theme.preview.accent }}
                          />
                        </div>
                        <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-sm text-app-text-primary">
                          {theme.name}
                          {isSelected && (
                            <Check
                              size={14}
                              className="shrink-0 text-app-accent"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}

                  <div className="min-w-0">
                    <p className="text-sm text-app-text-primary">
                      Transparent background
                    </p>
                    <p className="mt-0.5 text-xs text-app-text-muted">
                      {transparencySupported
                        ? 'Blur the desktop behind the window (macOS vibrancy / Windows acrylic).'
                        : 'Not supported on this platform.'}
                    </p>
                  </div>
                  <label
                    className={`flex shrink-0 items-center gap-1.5 ${
                      transparencySupported
                        ? 'cursor-pointer'
                        : 'cursor-not-allowed opacity-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label="Transparent background"
                      checked={transparentBackground}
                      disabled={!transparencySupported}
                      onChange={(e) =>
                        onChangeTransparentBackground(e.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-app-accent"
                    />
                    <span className="text-xs text-app-text-secondary">
                      Enabled
                    </span>
                  </label>
                </div>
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
                      onChange={(ui) =>
                        onChangeFontSettings({ ...fontSettings, ui })
                      }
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
                  Enter any font name or a comma-separated font family stack
                  (e.g. {'"'}JetBrains Mono
                  {'"'}, {'"'}Hiragino Sans{'"'}, monospace). Missing fonts
                  automatically fall back to the next available family and are
                  flagged below each field. The editor font and size apply to
                  both the editor pane and the markdown preview, including code
                  blocks.
                </p>
              </div>
            )}

            {activeSection === 'editor' && (
              <div>
                <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
                  Editor
                </p>
                <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-app-border-strong bg-app-surface p-3">
                  <div className="min-w-0">
                    <p className="text-sm text-app-text-primary">
                      Live preview
                    </p>
                    <p className="mt-0.5 text-xs text-app-text-muted">
                      Style Markdown inline while editing. The line with the
                      cursor keeps its raw syntax.
                    </p>
                  </div>
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      aria-label="Live preview"
                      checked={livePreview}
                      onChange={(e) => onChangeLivePreview(e.target.checked)}
                      className="h-3.5 w-3.5 accent-app-accent"
                    />
                    <span className="text-xs text-app-text-secondary">
                      Enabled
                    </span>
                  </label>
                </div>
                <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-app-border-strong bg-app-surface p-3">
                  <div className="min-w-0">
                    <p className="text-sm text-app-text-primary">Vim mode</p>
                    <p className="mt-0.5 text-xs text-app-text-muted">
                      Enable Vim keybindings for modal editing.
                    </p>
                  </div>
                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      aria-label="Vim mode"
                      checked={vimMode}
                      onChange={(e) => onChangeVimMode(e.target.checked)}
                      className="h-3.5 w-3.5 accent-app-accent"
                    />
                    <span className="text-xs text-app-text-secondary">
                      Enabled
                    </span>
                  </label>
                </div>
              </div>
            )}

            {activeSection === 'graph' && (
              <div>
                <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
                  Graph
                </p>
                <GraphSettings
                  value={graphSettings}
                  onChange={onChangeGraphSettings}
                />
              </div>
            )}

            {activeSection === 'keybindings' && (
              <div>
                <p className="mb-3 mt-8 text-xs font-medium uppercase tracking-wider text-app-text-muted">
                  Keybindings
                </p>
                <KeymapSettings
                  overrides={keymapOverrides}
                  onChange={onChangeKeymap}
                  onCaptureChange={onKeymapCaptureChange}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
