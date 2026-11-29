import { describe, expect, it } from 'vite-plus/test';
import { render, screen } from '@testing-library/react';
import App from './App.tsx';

describe('App', () => {
  it('renders the download page without crashing', () => {
    render(<App />);
    expect(screen.queryByRole('heading', { name: 'Note App' })).not.toBeNull();
  });

  it('renders download buttons for all platforms', () => {
    render(<App />);
    expect(
      screen.queryByRole('button', { name: /Download for macOS/i }),
    ).not.toBeNull();
    expect(
      screen.queryByRole('button', { name: /Download for Windows/i }),
    ).not.toBeNull();
    expect(
      screen.queryByRole('button', { name: /Download for Linux/i }),
    ).not.toBeNull();
  });

  it('renders the features section', () => {
    render(<App />);
    expect(
      screen.queryByRole('heading', { name: /Everything you need for notes/i }),
    ).not.toBeNull();
  });

  it('renders the download table', () => {
    render(<App />);
    expect(screen.queryByRole('heading', { name: /Download/i })).not.toBeNull();
  });

  it('renders the plugins marketplace placeholder', () => {
    render(<App />);
    expect(
      screen.queryByRole('heading', { name: /Plugins & Marketplace/i }),
    ).not.toBeNull();
  });

  it('renders the FAQ section', () => {
    render(<App />);
    expect(
      screen.queryByRole('heading', { name: /Frequently asked questions/i }),
    ).not.toBeNull();
  });
});
