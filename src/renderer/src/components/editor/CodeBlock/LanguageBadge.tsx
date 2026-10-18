import type { CodeLanguageDisplay } from '#renderer/lib/code-language';
import { badgeTextColor } from '#renderer/lib/code-language';
import { languageIcon } from '#renderer/lib/language-icons';

interface Props {
  language: CodeLanguageDisplay;
}

export const LanguageBadge = ({ language }: Props) => {
  const icon = languageIcon(language.id);
  const textColor = badgeTextColor(language.color);

  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className="inline-flex h-4 w-6 items-center justify-center rounded text-[9px] font-semibold leading-none tracking-tight"
        style={{
          backgroundColor: language.color,
          color: textColor,
        }}
      >
        {icon ? (
          <svg
            viewBox="0 0 24 24"
            className="h-3 w-3"
            fill="currentColor"
            focusable="false"
          >
            <path d={icon.path} />
          </svg>
        ) : (
          language.mono
        )}
      </span>
      <span className="text-xs font-medium text-app-text-secondary">
        {language.label}
      </span>
    </span>
  );
};
