import { describe, expect, it } from 'vite-plus/test';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App.tsx';

const FEATURE_HEADINGS = [
  'Markdown that stays out of your way',
  'Connect the dots between notes',
  'Find anything without a round-trip',
  'A safety net for every change',
];

function attribute(element: HTMLElement | null, name: string) {
  return element?.getAttribute(name) ?? null;
}

describe('Homepage', () => {
  it('renders the hero and primary call to action', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Your notes\. Your files\./,
      }),
    ).not.toBeNull();

    const downloadLinks = screen.getAllByRole('link', {
      name: /Download Note App/i,
    });
    expect(downloadLinks.length).toBeGreaterThan(0);
    for (const link of downloadLinks) {
      expect(attribute(link, 'href')).toBe('#download');
    }
  });

  it('exposes the main navigation anchors', () => {
    render(<App />);

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(
      attribute(within(nav).getByRole('link', { name: 'Features' }), 'href'),
    ).toBe('#features');
    expect(
      attribute(
        within(nav).getByRole('link', { name: 'Why local-first' }),
        'href',
      ),
    ).toBe('#why');
    expect(
      attribute(within(nav).getByRole('link', { name: 'Download' }), 'href'),
    ).toBe('#download');
    expect(
      attribute(within(nav).getByRole('link', { name: 'FAQ' }), 'href'),
    ).toBe('#faq');
  });

  it('renders the four feature showcases', () => {
    render(<App />);

    for (const heading of FEATURE_HEADINGS) {
      expect(
        screen.getByRole('heading', { level: 3, name: heading }),
      ).not.toBeNull();
    }
  });

  it('renders download cards without fake release metadata', () => {
    render(<App />);

    for (const platform of ['macOS', 'Windows', 'Linux']) {
      expect(
        screen.getByRole('heading', {
          level: 3,
          name: `Note App for ${platform}`,
        }),
      ).not.toBeNull();
    }

    expect(
      screen.getAllByRole('button', { name: /Not available yet/i }),
    ).toHaveLength(3);
    expect(screen.getAllByText('Coming soon')).toHaveLength(3);

    expect(screen.queryByText(/sha256/i)).toBeNull();
    expect(screen.queryByText('1.0.0')).toBeNull();
  });

  it('toggles the FAQ accordion', () => {
    render(<App />);

    const question = screen.getByRole('button', {
      name: 'Is Note App really offline?',
    });
    const panelName = 'Is Note App really offline?';

    expect(attribute(question, 'aria-expanded')).toBe('true');
    expect(screen.queryByRole('region', { name: panelName })).not.toBeNull();

    fireEvent.click(question);
    expect(attribute(question, 'aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: panelName })).toBeNull();

    fireEvent.click(question);
    expect(attribute(question, 'aria-expanded')).toBe('true');
    expect(screen.queryByRole('region', { name: panelName })).not.toBeNull();
  });

  it('opens and closes the mobile menu', () => {
    render(<App />);

    expect(screen.queryByRole('navigation', { name: 'Mobile' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    const closeButton = screen.getByRole('button', { name: 'Close menu' });
    expect(attribute(closeButton, 'aria-expanded')).toBe('true');

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile' });
    expect(
      within(mobileNav).getByRole('link', { name: 'Features' }),
    ).not.toBeNull();

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Features' }));
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).toBeNull();
  });

  it('links to the GitHub repository from the footer', () => {
    render(<App />);

    const footer = screen.getByRole('contentinfo');
    expect(
      attribute(within(footer).getByRole('link', { name: 'GitHub' }), 'href'),
    ).toBe('https://github.com/Makky1220/note-app-desktop');
  });
});
