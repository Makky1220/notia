import type { Lang, PrivacyTranslation } from '../i18n';
import { Check, FileText, Folder, GitBranch, Lock } from 'lucide-react';

const PRIVACY_POINTS_EN = [
  'Plain .md files in a folder you choose',
  'No telemetry, no analytics, no account',
  'Works offline, by design',
  'Open source — inspect every line',
] as const;

const PRIVACY_POINTS_JA = [
  '選択したフォルダー内のプレーン .md ファイル',
  'テレメトリなし、アナリティクスなし、アカウントなし',
  '設計によるオフライン動作',
  'オープンソース — すべての行を検査可能',
] as const;

interface Props {
  lang: Lang;
  t: PrivacyTranslation;
}

export function PrivacyBand({ lang, t }: Props) {
  const points = lang === 'ja' ? PRIVACY_POINTS_JA : PRIVACY_POINTS_EN;

  return (
    <section
      id="privacy"
      className="border-y border-app-border/40 bg-app-surface/30 px-4 py-20 sm:px-6 md:py-24 lg:px-8"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-app-accent uppercase">
            {t.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-app-text-primary md:text-4xl">
            {t.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-app-text-secondary">
            {t.description}
          </p>

          <ul className="mt-7 space-y-3">
            {points.map((point) => (
              <li
                key={point}
                className="flex items-center gap-3 text-sm text-app-text-secondary"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-app-success/10 text-app-success">
                  <Check className="h-3 w-3" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-app-border bg-app-bg/70 p-5 shadow-2xl shadow-black/30">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-mono text-xs text-app-text-secondary">
              <Folder className="h-4 w-4 text-app-accent" />
              ~/Notes
            </span>
            <span className="flex items-center gap-1 rounded-full bg-app-success/10 px-2 py-1 text-[10px] font-medium text-app-success">
              <Lock className="h-3 w-3" />
              {t.diskLabel}
            </span>
          </div>

          <div className="space-y-1.5 font-mono text-[11px] text-app-text-muted">
            <div className="flex items-center gap-2 text-app-text-secondary">
              <Folder className="h-3.5 w-3.5" />
              daily/
            </div>
            <div className="flex items-center gap-2 pl-5">
              <FileText className="h-3.5 w-3.5" />
              2026-12-07.md
            </div>
            <div className="flex items-center gap-2 pl-5">
              <FileText className="h-3.5 w-3.5" />
              2026-12-06.md
            </div>
            <div className="mt-1 flex items-center gap-2 text-app-text-secondary">
              <Folder className="h-3.5 w-3.5" />
              notes/
            </div>
            <div className="flex items-center gap-2 rounded bg-app-accent/10 px-1.5 py-1 pl-5 text-app-text-primary">
              <FileText className="h-3.5 w-3.5 text-app-accent" />
              Building a second brain.md
            </div>
            <div className="flex items-center gap-2 pl-5">
              <FileText className="h-3.5 w-3.5" />
              Reading list.md
            </div>
            <div className="mt-1 flex items-center gap-2 text-app-text-secondary">
              <GitBranch className="h-3.5 w-3.5" />
              .git/
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-app-border pt-3 text-[10px] text-app-text-muted">
            <span>{t.bottomLeft}</span>
            <span>{t.bottomRight}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
