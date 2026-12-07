import { Download } from 'lucide-react';
import { GITHUB_URL } from '../lib/links';
import { AppPreview } from './AppPreview';
import { CtaButton } from './CtaButton';
import { GitHubIcon } from './GitHubIcon';

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-14 pb-24 md:pt-20 md:pb-32">
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
      >
        <div className="absolute -top-56 left-1/2 h-[38rem] w-[38rem] -translate-x-1/2 rounded-full bg-app-accent/15 blur-3xl" />
        <div className="absolute top-28 right-[8%] h-72 w-72 rounded-full bg-[#863bff]/10 blur-3xl" />
        <div className="bg-grid absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-app-border bg-app-surface/60 px-3 py-1 text-xs text-app-text-secondary">
              <span className="h-1.5 w-1.5 rounded-full bg-app-accent" />
              Local-first · Open source · No account
            </span>

            <h1 className="mx-auto mt-6 max-w-4xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance text-app-text-primary sm:text-5xl md:text-6xl lg:text-7xl">
              Your notes. Your files.
              <br />
              <span className="text-gradient-accent">Your machine.</span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-app-text-secondary sm:text-lg">
              Note App is a local-first Markdown workspace with instant offline
              search, wiki-link graphs, and Git-backed history. No account, no
              cloud, no tracking.
            </p>
          </div>

          <div className="mt-9 flex animate-fade-up flex-col items-center justify-center gap-3 [animation-delay:120ms] sm:flex-row">
            <CtaButton href="#download" size="lg">
              <Download className="h-4.5 w-4.5" />
              Download Note App
            </CtaButton>
            <CtaButton
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              size="lg"
            >
              <GitHubIcon className="h-[18px] w-[18px]" />
              View on GitHub
            </CtaButton>
          </div>

          <p className="mt-5 animate-fade-up text-xs text-app-text-muted [animation-delay:200ms]">
            Free &amp; open source · macOS, Windows, Linux
          </p>
        </div>

        <div className="mt-14 animate-fade-up [animation-delay:280ms] md:mt-20">
          <AppPreview />
        </div>
      </div>
    </section>
  );
}
