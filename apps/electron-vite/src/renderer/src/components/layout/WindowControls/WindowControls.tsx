import { Copy, Minus, Square, X } from 'lucide-react';
import { useMemo } from 'react';

import { createTranslator } from '#renderer/lib/i18n';
import { getDictionary } from '#renderer/locales';
import type { Locale } from '#shared/locale';

interface Props {
  isMaximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  locale: Locale;
}

/**
 * Windows / Linux 用のカスタムウィンドウコントロール。
 * `titleBarStyle: 'hidden'` で消えたタイトルバーの代わりに Header 右端へ置く。
 */
export const WindowControls = ({
  isMaximized,
  onMinimize,
  onToggleMaximize,
  onClose,
  locale,
}: Props) => {
  const { t } = useMemo(
    () => createTranslator(locale, getDictionary(locale)),
    [locale],
  );

  const buttonClass =
    'flex h-9 w-[46px] items-center justify-center text-app-text-secondary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-app-accent';
  const maximizeLabel = isMaximized
    ? t('app.window.restore')
    : t('app.window.maximize');

  return (
    <div
      style={{ WebkitAppRegion: 'no-drag' } as any}
      className="flex h-9 shrink-0 items-stretch"
    >
      <button
        type="button"
        aria-label={t('app.window.minimize')}
        title={t('app.window.minimize')}
        onClick={onMinimize}
        className={`${buttonClass} hover:bg-app-hover hover:text-app-text-primary`}
      >
        <Minus size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        aria-label={maximizeLabel}
        title={maximizeLabel}
        onClick={onToggleMaximize}
        className={`${buttonClass} hover:bg-app-hover hover:text-app-text-primary`}
      >
        {isMaximized ? (
          <Copy size={13} strokeWidth={1.5} />
        ) : (
          <Square size={12} strokeWidth={1.5} />
        )}
      </button>
      <button
        type="button"
        aria-label={t('app.window.close')}
        title={t('app.window.close')}
        onClick={onClose}
        className={`${buttonClass} hover:bg-[#c42b1c] hover:text-white focus-visible:ring-white active:bg-[#b22a1c]`}
      >
        <X size={14} strokeWidth={1.5} />
      </button>
    </div>
  );
};
