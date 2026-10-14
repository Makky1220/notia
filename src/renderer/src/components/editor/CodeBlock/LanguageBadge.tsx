import type { CodeLanguageDisplay } from '#renderer/lib/code-language';
import { badgeTextColor } from '#renderer/lib/code-language';

interface Props {
  language: CodeLanguageDisplay;
}

export const LanguageBadge = ({ language }: Props) => (
  <span className="inline-flex items-center gap-2">
    <span
      aria-hidden="true"
      className="inline-flex h-4 w-6 items-center justify-center rounded text-[9px] font-semibold leading-none tracking-tight"
      style={{
        backgroundColor: language.color,
        color: badgeTextColor(language.color),
      }}
    >
      {language.mono}
    </span>
    <span className="text-xs font-medium text-app-text-secondary">
      {language.label}
    </span>
  </span>
);
