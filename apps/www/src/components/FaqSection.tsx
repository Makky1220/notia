import type { Lang, FaqTranslation } from '../i18n';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { GITHUB_URL } from '../lib/links';
import { SectionHeading } from './SectionHeading';

const FAQS_EN = [
  {
    question: 'Is Notia really offline?',
    answer:
      'Yes. Notia is a desktop application that runs entirely on your machine. Your notes, search index, settings, and history all live locally. There is no server to talk to.',
  },
  {
    question: 'Where are my notes stored?',
    answer:
      'You choose a vault folder on your computer. Notes are stored as plain .md files with frontmatter metadata for tags, timestamps, and IDs. Open the folder in any editor and the files are all there.',
  },
  {
    question: 'Can I sync across devices?',
    answer:
      'Not built in. Version history uses a local Git repository that never pushes anywhere. If you want cross-device access, you can sync the vault folder with your own tool, such as iCloud Drive, Dropbox, or Syncthing.',
  },
  {
    question: 'Which platforms are supported?',
    answer:
      'macOS, Windows, and Linux. The first public installers have not been published yet; watch the GitHub releases page or build from source in the meantime.',
  },
  {
    question: 'Is it open source?',
    answer:
      'Yes. The desktop app is open source and hosted on GitHub. You can read the code, run it locally, and contribute.',
  },
  {
    question: 'Are plugins available?',
    answer:
      'Not yet. Bundled theme packs already run through the plugin system, but there is no public plugin marketplace or third-party plugin API released.',
  },
] as const;

const FAQS_JA = [
  {
    question: 'Notia は本当にオフラインですか？',
    answer:
      'はい。Notia はマシン上で完全に動作するデスクトップアプリケーションです。ノート、検索インデックス、設定、履歴はすべてローカルにあります。通信先のサーバーはありません。',
  },
  {
    question: 'ノートはどこに保存されますか？',
    answer:
      'コンピューター上のヴォルトフォルダーを選択します。ノートはタグ、タイムスタンプ、ID のメタデータ付きのプレーン .md ファイルとして保存されます。フォルダーを任意のエディタで開けば、ファイルはすべてそこにあります。',
  },
  {
    question: 'デバイス間で同期できますか？',
    answer:
      '標準では組み込まれていません。バージョン履歴はどこにもプッシュしないローカル Git リポジトリを使用します。デバイス間でアクセスしたい場合は、iCloud Drive、Dropbox、Syncthing などの独自ツールでヴォルトフォルダーを同期できます。',
  },
  {
    question: 'サポートされているプラットフォームは？',
    answer:
      'macOS、Windows、Linux。最初の公開インストーラーはまだリリースされていません。GitHub のリリースページをウォッチするか、その間はソースからビルドしてください。',
  },
  {
    question: 'オープンソースですか？',
    answer:
      'はい。デスクトップアプリはオープンソースで GitHub にホストされています。コードを読み、ローカルで実行し、貢献できます。',
  },
  {
    question: 'プラグインは利用可能ですか？',
    answer:
      'まだです。バンドルテーマパックはすでにプラグインシステムで動作しますが、公開プラグインマーケットプレイスやサードパーティプラグイン API はまだリリースされていません。',
  },
] as const;

interface Props {
  lang: Lang;
  t: FaqTranslation;
}

export function FaqSection({ lang, t }: Props) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const faqs = lang === 'ja' ? FAQS_JA : FAQS_EN;

  return (
    <section
      id="faq"
      className="border-t border-app-border/40 bg-app-surface/30 px-4 py-20 sm:px-6 md:py-28 lg:px-8"
    >
      <div className="mx-auto max-w-3xl">
        <SectionHeading
          eyebrow={t.eyebrow}
          title={t.title}
          description={t.description}
        />

        <div className="mt-12 divide-y divide-app-border overflow-hidden rounded-xl border border-app-border bg-app-bg/60">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;

            return (
              <div key={faq.question}>
                <h3>
                  <button
                    type="button"
                    id={`faq-button-${index}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${index}`}
                    onClick={() => {
                      setOpenIndex(isOpen ? null : index);
                    }}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-app-surface/40 focus-visible:ring-2 focus-visible:ring-app-accent focus-visible:ring-inset"
                  >
                    <span className="text-sm font-medium text-app-text-primary">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-app-text-muted transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </h3>

                <div
                  id={`faq-panel-${index}`}
                  role="region"
                  aria-labelledby={`faq-button-${index}`}
                  hidden={!isOpen}
                  className="animate-fade-up px-5 pb-4"
                >
                  <p className="text-sm leading-relaxed text-app-text-secondary">
                    {faq.answer}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-6 text-center text-sm text-app-text-muted">
          {t.stillCurious}{' '}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-app-accent underline decoration-app-accent/30 underline-offset-2 transition-colors hover:text-app-accent-hover"
          >
            {t.openIssue}
          </a>
          。
        </p>
      </div>
    </section>
  );
}
