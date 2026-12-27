import { AlertCircle, Menu, Network } from 'lucide-react';
import { useMemo } from 'react';

import { Button } from '@notia/ui';
import { createTranslator } from '#renderer/lib/i18n';
import { getDictionary } from '#renderer/locales';
import type { Locale } from '#shared/locale';
import type { UpdateState } from '#shared/update-status';

interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  mainView: 'note' | 'graph';
  onToggleMainView: () => void;
  /** アップデート状態（'available' または 'downloaded' のときだけ表示）。 */
  updateState?: UpdateState;
  onCheckForUpdates?: () => void;
  onInstallUpdate?: () => void;
  locale: Locale;
}

export const Header = ({
  isOpen,
  onMenuClick,
  mainView,
  onToggleMainView,
  updateState,
  onCheckForUpdates = () => {},
  onInstallUpdate = () => {},
  locale,
}: Props) => {
  // プラットフォーム判定はレンダー時に確定する静的値なので state にしない。
  const isMac =
    typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac');

  const { t } = useMemo(
    () => createTranslator(locale, getDictionary(locale)),
    [locale],
  );

  const isDownloaded = updateState === 'downloaded';

  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className="flex h-9 shrink-0 items-center gap-1 border-b border-app-border bg-app-base pr-2 select-none"
    >
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className={`flex shrink-0 items-center justify-center pl-2 ${
          !isOpen && isMac ? 'ml-18' : ''
        }`}
      >
        <Button variant="icon" size="sm" onClick={onMenuClick}>
          <Menu size={18} />
        </Button>
      </div>
      {/* ヘッダーの空きは drag のまま残す。 */}
      <div
        style={{ WebkitAppRegion: 'drag' } as any}
        className="flex min-w-0 flex-1 items-center"
      />
      <div
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="flex shrink-0 items-center pr-1"
      >
        <Button
          variant="icon"
          size="sm"
          onClick={onToggleMainView}
          aria-pressed={mainView === 'graph'}
          title="Graph view"
          aria-label="Graph view"
        >
          <Network size={16} />
        </Button>
        {updateState === 'available' || updateState === 'downloaded' ? (
          <Button
            variant="icon"
            size="sm"
            onClick={isDownloaded ? onInstallUpdate : onCheckForUpdates}
            aria-label={
              isDownloaded
                ? t('app.update.installAriaLabel')
                : t('app.update.checkAriaLabel')
            }
            title={t('app.update.availableShort')}
            className="ml-1"
          >
            <AlertCircle size={16} />
          </Button>
        ) : null}
      </div>
    </header>
  );
};
