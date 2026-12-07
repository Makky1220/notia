import {
  ArrowUpRight,
  Download,
  Laptop,
  Monitor,
  Terminal,
} from 'lucide-react';
import { BUILD_FROM_SOURCE_URL, RELEASES_URL } from '../lib/links';
import { SectionHeading } from './SectionHeading';

const PLATFORMS = [
  {
    name: 'macOS',
    icon: Laptop,
    requirement: 'DMG installer',
  },
  {
    name: 'Windows',
    icon: Monitor,
    requirement: 'EXE installer',
  },
  {
    name: 'Linux',
    icon: Terminal,
    requirement: 'AppImage · deb · snap',
  },
] as const;

export function DownloadSection() {
  return (
    <section id="download" className="px-4 py-20 sm:px-6 md:py-28 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <SectionHeading
          eyebrow="Download"
          title="Download Note App"
          description="Available for macOS, Windows, and Linux. The first public build is on its way."
        />

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {PLATFORMS.map((platform) => (
            <div
              key={platform.name}
              className="flex flex-col rounded-xl border border-app-border bg-app-bg/60 p-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-app-border bg-app-surface text-app-text-secondary">
                  <platform.icon className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-app-border bg-app-surface px-2.5 py-1 text-[10px] font-medium text-app-text-muted">
                  Coming soon
                </span>
              </div>

              <h3 className="mt-5 text-base font-semibold text-app-text-primary">
                Note App for {platform.name}
              </h3>
              <p className="mt-1 text-sm text-app-text-muted">
                {platform.requirement}
              </p>

              <button
                type="button"
                disabled
                className="mt-6 inline-flex h-10 cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-app-border bg-app-surface/60 text-sm text-app-text-muted opacity-80"
              >
                <Download className="h-4 w-4" />
                Not available yet
              </button>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-app-border bg-app-surface/40 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-app-text-primary">
              The first public build has not shipped yet.
            </p>
            <p className="mt-1 text-sm text-app-text-secondary">
              Watch releases on GitHub, or build the desktop app from source
              today.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-app-border bg-app-bg px-3 text-sm text-app-text-secondary transition-colors hover:border-app-border-strong hover:text-app-text-primary"
            >
              Releases
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <a
              href={BUILD_FROM_SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-app-border bg-app-bg px-3 text-sm text-app-text-secondary transition-colors hover:border-app-border-strong hover:text-app-text-primary"
            >
              Build from source
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
