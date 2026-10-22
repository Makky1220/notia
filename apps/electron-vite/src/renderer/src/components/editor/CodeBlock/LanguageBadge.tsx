import type { CodeLanguageDisplay } from '#renderer/lib/code-language';
import { languageIcon } from '#renderer/lib/language-icons';

interface Props {
  language: CodeLanguageDisplay;
}

/**
 * Header mark for a fenced code block: the language's logo, or the monogram
 * when simple-icons has no brand-accurate logo. No chip and no visible label —
 * the logo is the theme's primary text color pushed a little toward black
 * (80/20 color-mix) so near-white logos on dark themes are not glaring. It is
 * a graphic, so 3:1 is the bar: measured 3.24:1 or better across all nine
 * bundled themes (light themes gain contrast). The monogram is text, so it
 * stays at full primary (4.86:1 or better). The language name stays available
 * to screen readers and to the native tooltip.
 */
const LOGO_COLOR_CLASS =
  'text-[color-mix(in_srgb,var(--app-text-primary)_80%,#000)]';

export const LanguageBadge = ({ language }: Props) => {
  const icon = languageIcon(language.id);

  if (!icon) {
    return (
      // no logo to carry a <title>, so the monogram gets a native tooltip
      <span
        className="text-xs font-semibold text-app-text-primary"
        title={language.label}
      >
        <span aria-hidden="true">{language.mono}</span>
        <span className="sr-only">{language.label}</span>
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      focusable="false"
      className={`h-4 w-4 ${LOGO_COLOR_CLASS}`}
      fill="currentColor"
    >
      <title>{language.label}</title>
      <path d={icon.path} />
    </svg>
  );
};
