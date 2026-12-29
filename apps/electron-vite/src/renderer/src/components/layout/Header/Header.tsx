import { AlertCircle, Menu, Network } from 'lucide-react';
import { useMemo } from 'react';

import { Button } from '@notia/ui';
import { createTranslator } from '#renderer/lib/i18n';
import { getDictionary } from '#renderer/locales';
import type { Locale } from '#shared/locale';
import type { UpdateState } from '#shared/update-status';
import { supportsCustomWindowControls } from '#shared/window-controls';
import { WindowControls } from '../WindowControls';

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
  /** 実行中のプラットフォーム。未指定時は userAgent から推定する。 */
  platform?: NodeJS.Platform;
  /** Windows / Linux のカスタムウィンドウコントロール用。 */
  isMaximized?: boolean;
  onMinimize?: () => void;
  onToggleMaximize?: () => void;
  onClose?: () => void;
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
  platform,
  isMaximized = false,
  onMinimize = () => {},
  onToggleMaximize = () => {},
  onClose = () => {},
}: Props) => {
  // プラットフォーム判定はレンダー時に確定する静的値なので state にしない。
  // 未指定かつ UA が Mac 以外のときは 'linux' とする。これはウィンドウ
  // コントロールの表示判定専用の近似値で、他の用途に使うと誤判定になる。
  const resolvedPlatform: NodeJS.Platform =
    platform ??
    (typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac')
      ? 'darwin'
      : 'linux');
  const isMac = resolvedPlatform === 'darwin';
  const showWindowControls = supportsCustomWindowControls(resolvedPlatform);

  const { t } = useMemo(
    () => createTranslator(locale, getDictionary(locale)),
    [locale],
  );

  const isDownloaded = updateState === 'downloaded';

  return (
    <header
      style={{ WebkitAppRegion: 'drag' } as any}
      className={`flex h-9 shrink-0 items-center gap-1 border-b border-app-border bg-app-base select-none ${
        showWindowControls ? 'pr-0' : 'pr-2'
      }`}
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
      {showWindowControls ? (
        <WindowControls
          isMaximized={isMaximized}
          onMinimize={onMinimize}
          onToggleMaximize={onToggleMaximize}
          onClose={onClose}
          locale={locale}
        />
      ) : null}
    </header>
  );
};
