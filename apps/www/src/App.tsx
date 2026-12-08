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
  return (
    <div id="top" className="min-h-screen bg-app-bg text-app-text-primary">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-md focus:bg-app-surface focus:px-4 focus:py-2 focus:text-sm focus:text-app-text-primary focus:ring-2 focus:ring-app-accent"
      >
        Skip to content
      </a>

      <SiteHeader />

      <main id="main">
        <Hero />
        <ValueProps />
        <FeatureShowcase />
        <FeatureGrid />
        <PrivacyBand />
        <DownloadSection />
        <FaqSection />
        <FinalCta />
      </main>

      <SiteFooter />
    </div>
  );
}
