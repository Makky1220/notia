import { useState } from 'react';
import type { Lang } from './i18n';
import { getDictionary } from './i18n';
import { DownloadSection } from './components/DownloadSection';
import { FaqSection } from './components/FaqSection';
import { FeatureGrid } from './components/FeatureGrid';
import { FeatureShowcase } from './components/FeatureShowcase';
import { FinalCta } from './components/FinalCta';
import { Hero } from './components/Hero';
import { PrivacyBand } from './components/PrivacyBand';
import { SiteFooter } from './components/SiteFooter';
import { SiteHeader } from './components/SiteHeader';
import { ValueProps } from './components/ValueProps';

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const t = getDictionary(lang);

  return (
    <div
      id="top"
      className="min-h-screen bg-app-bg text-app-text-primary"
      lang={lang}
      dir={lang === 'ja' ? 'auto' : 'ltr'}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-md focus:bg-app-surface focus:px-4 focus:py-2 focus:text-sm focus:text-app-text-primary focus:ring-2 focus:ring-app-accent"
      >
        Skip to content
      </a>

      <SiteHeader lang={lang} t={t.header} onLangChange={setLang} />

      <main id="main">
        <Hero lang={lang} t={t.hero} />
        <ValueProps lang={lang} t={t.valueProps} />
        <FeatureShowcase lang={lang} t={t.featureShowcase} />
        <FeatureGrid lang={lang} t={t.featureGrid} />
        <PrivacyBand lang={lang} t={t.privacy} />
        <DownloadSection lang={lang} t={t.download} />
        <FaqSection lang={lang} t={t.faq} />
        <FinalCta t={t.finalCta} />
      </main>

      <SiteFooter lang={lang} t={t.footer} />
    </div>
  );
}
