import { Download } from 'lucide-react';
import { GITHUB_URL } from '../lib/links';
import { CtaButton } from './CtaButton';
import { GitHubIcon } from './GitHubIcon';

export function FinalCta() {
  return (
    <section className="px-4 py-20 sm:px-6 md:py-28 lg:px-8">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-2xl border border-app-border bg-app-surface/40 px-6 py-14 text-center md:px-12 md:py-20">
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <div className="bg-grid absolute inset-0 opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_72%)]" />
          <div className="absolute -top-28 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-app-accent/20 blur-3xl" />
          <div className="absolute -right-10 bottom-0 h-56 w-56 rounded-full bg-[#863bff]/10 blur-3xl" />
        </div>

        <div className="relative">
          <img src="/favicon.png" alt="" className="mx-auto h-12 w-12" />
          <img src="/favicon.svg" alt="" className="mx-auto h-12 w-12" />
          <h2 className="mt-6 text-3xl font-semibold tracking-tight text-balance text-app-text-primary md:text-4xl">
            Ready to own your notes?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-app-text-secondary">
            Start with a folder of Markdown files. Notia keeps everything
            readable, searchable, and yours.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <CtaButton href="#download" size="lg">
              <Download className="h-4.5 w-4.5" />
              Download Notia
            </CtaButton>
            <CtaButton
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
              size="lg"
            >
              <GitHubIcon className="h-[18px] w-[18px]" />
              Star on GitHub
            </CtaButton>
          </div>
        </div>
      </div>
    </section>
  );
}
