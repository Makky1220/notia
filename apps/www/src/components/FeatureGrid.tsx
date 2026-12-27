import type { Lang, FeatureGridTranslation } from '../i18n';
import {
  CalendarDays,
  Command,
  Image,
  LayoutTemplate,
  Palette,
  Tag,
} from 'lucide-react';
import { SectionHeading } from './SectionHeading';

const SMALL_FEATURES_EN = [
  {
    icon: Tag,
    title: 'Tags',
    description: 'Flat tags for browsing across folders.',
  },
  {
    icon: CalendarDays,
    title: 'Daily notes',
    description: 'A calendar that creates dated notes for you.',
  },
  {
    icon: LayoutTemplate,
    title: 'Templates',
    description: 'Reusable structures for recurring notes.',
  },
  {
    icon: Command,
    title: 'Command palette',
    description: 'Run anything from the keyboard with ⌘P / Ctrl+P.',
  },
  {
    icon: Palette,
    title: 'Themes',
    description: 'Nine bundled themes, including light and dark.',
  },
  {
    icon: Image,
    title: 'Images',
    description: 'Paste screenshots straight into a note.',
  },
] as const;

const SMALL_FEATURES_JA = [
  {
    icon: Tag,
    title: 'タグ',
    description: 'フォルダーを横断して閲覧するためのフラットタグ。',
  },
  {
    icon: CalendarDays,
    title: 'デイリーノート',
    description: '日付付きノートを作成するカレンダー。',
  },
  {
    icon: LayoutTemplate,
    title: 'テンプレート',
    description: '繰り返しのノートのための再利用可能な構造。',
  },
  {
    icon: Command,
    title: 'コマンドパレット',
    description: 'キーボードから ⌘P / Ctrl+P で何でも実行。',
  },
  {
    icon: Palette,
    title: 'テーマ',
    description: 'ライトとダークを含む 9 つのバンドルテーマ。',
  },
  {
    icon: Image,
    title: '画像',
    description: 'スクリーンショットをノートに直接貼り付け。',
  },
] as const;

interface Props {
  lang: Lang;
  t: FeatureGridTranslation;
}

export function FeatureGrid({ lang, t }: Props) {
  const items = lang === 'ja' ? SMALL_FEATURES_JA : SMALL_FEATURES_EN;

  return (
    <section className="border-t border-app-border/40 px-4 py-20 sm:px-6 md:py-24 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((feature) => (
            <div
              key={feature.title}
              className="flex gap-4 rounded-xl border border-app-border bg-app-bg/50 p-5 transition-colors hover:border-app-accent/40 hover:bg-app-surface/40"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-app-surface text-app-accent">
                <feature.icon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-app-text-primary">
                  {feature.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-app-text-secondary">
                  {feature.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
