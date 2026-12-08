import { DOCS_URL, GITHUB_URL, RELEASES_URL } from '../lib/links';
import { GitHubIcon } from './GitHubIcon';

const CURRENT_YEAR = new Date().getFullYear();

const PRODUCT_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Why local-first', href: '#why' },
  { label: 'Download', href: '#download' },
  { label: 'FAQ', href: '#faq' },
] as const;

const RESOURCE_LINKS = [
  { label: 'GitHub', href: GITHUB_URL },
  { label: 'Documentation', href: DOCS_URL },
  { label: 'Releases', href: RELEASES_URL },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-app-border/40 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 md:flex-row md:justify-between">
        <div className="max-w-sm">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-app-accent"
          >
            <img src="/favicon.png" alt="" className="h-7 w-7" />
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            <span className="text-sm font-semibold tracking-tight">Notia</span>
          </a>
          <p className="mt-3 text-sm leading-relaxed text-app-text-muted">
            A local-first Markdown workspace. Your notes stay on your machine.
          </p>
          <p className="mt-4 text-xs text-app-text-muted">
            Built with Electron, React, and SQLite.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-10 sm:gap-16">
          <div>
            <h2 className="text-xs font-semibold tracking-[0.15em] text-app-text-muted uppercase">
              Product
            </h2>
            <ul className="mt-3 space-y-2">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-sm text-app-text-secondary transition-colors hover:text-app-text-primary"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-[0.15em] text-app-text-muted uppercase">
              Resources
            </h2>
            <ul className="mt-3 space-y-2">
              {RESOURCE_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-app-text-secondary transition-colors hover:text-app-text-primary"
                  >
                    {link.label}
                    {link.label === 'GitHub' ? (
                      <GitHubIcon className="h-3.5 w-3.5" />
                    ) : null}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="#privacy"
                  className="text-sm text-app-text-secondary transition-colors hover:text-app-text-primary"
                >
                  Privacy approach
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-10 flex max-w-6xl flex-col gap-2 border-t border-app-border/40 pt-6 text-xs text-app-text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>© {CURRENT_YEAR} Notia contributors.</p>
        <p>Local-first, by design.</p>
      </div>
    </footer>
  );
}
