import type { CodeLanguageDisplay } from '#renderer/lib/code-language';
import { languageIcon } from '#renderer/lib/language-icons';

interface Props {
  language: CodeLanguageDisplay;
}

/**
 * Header mark for a fenced code block: the language's logo, or the monogram
 * when simple-icons has no brand-accurate logo. No chip and no visible label —
 * the glyph is painted in the theme's primary text color (4.86:1 or better on
 * the code block background in all nine bundled themes) so it follows light
 * and dark themes, and the language name stays available to screen readers and
 * to the native tooltip.
 */
export const LanguageBadge = ({ language }: Props) => {
  const icon = languageIcon(language.id);

  if (!icon) {
    return (
      <span className="text-xs font-semibold text-app-text-primary">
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
      className="h-4 w-4 text-app-text-primary"
      fill="currentColor"
    >
      <title>{language.label}</title>
      <path d={icon.path} />
    </svg>
  );
};
