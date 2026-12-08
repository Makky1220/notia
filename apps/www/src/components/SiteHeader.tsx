import { useState } from 'react';
import { Download, Menu, X } from 'lucide-react';
import { GITHUB_URL } from '../lib/links';
import { GitHubIcon } from './GitHubIcon';

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'Why local-first', href: '#why' },
  { label: 'Download', href: '#download' },
  { label: 'FAQ', href: '#faq' },
] as const;

export function SiteHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const closeMenu = () => {
    setIsMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-app-border/60 bg-app-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          onClick={closeMenu}
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-app-accent"
        >
          <img src="/favicon.png" alt="" className="h-7 w-7" />
          <img src="/favicon.svg" alt="" className="h-7 w-7" />
          <span className="text-sm font-semibold tracking-tight">Notia</span>
        </a>

        <nav
          aria-label="Main"
          className="ml-6 hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm text-app-text-secondary transition-colors hover:bg-app-surface hover:text-app-text-primary focus-visible:ring-2 focus-visible:ring-app-accent"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Notia on GitHub"
            className="hidden h-9 w-9 items-center justify-center rounded-md text-app-text-muted transition-colors hover:bg-app-surface hover:text-app-text-primary sm:inline-flex"
          >
            <GitHubIcon className="h-[18px] w-[18px]" />
          </a>
          <a
            href="#download"
            className="hidden h-9 items-center gap-2 rounded-lg bg-app-accent px-3.5 text-sm font-medium text-app-accent-fg transition-colors hover:bg-app-accent-hover sm:inline-flex"
          >
            <Download className="h-4 w-4" />
            Download
          </a>
          <button
            type="button"
            onClick={() => {
              setIsMenuOpen((open) => !open);
            }}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
            aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-app-text-secondary transition-colors hover:bg-app-surface hover:text-app-text-primary focus-visible:ring-2 focus-visible:ring-app-accent md:hidden"
          >
            {isMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      <div
        id="mobile-menu"
        hidden={!isMenuOpen}
        className="border-t border-app-border/60 bg-app-bg/95 px-4 py-3 backdrop-blur-xl md:hidden"
      >
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={closeMenu}
              className="rounded-md px-3 py-2 text-sm text-app-text-secondary transition-colors hover:bg-app-surface hover:text-app-text-primary"
            >
              {link.label}
            </a>
          ))}
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeMenu}
            className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-app-text-secondary transition-colors hover:bg-app-surface hover:text-app-text-primary"
          >
            <GitHubIcon className="h-4 w-4" />
            GitHub
          </a>
          <a
            href="#download"
            onClick={closeMenu}
            className="mt-2 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-app-accent px-4 text-sm font-medium text-app-accent-fg transition-colors hover:bg-app-accent-hover"
          >
            <Download className="h-4 w-4" />
            Download
          </a>
        </nav>
      </div>
    </header>
  );
}
