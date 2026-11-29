import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from './App.tsx';

describe('App', () => {
  it('renders the download page without crashing', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Note App' })).toBeInTheDocument();
  });

  it('renders download buttons for all platforms', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: /Download for macOS/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download for Windows/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download for Linux/i })).toBeInTheDocument();
  });

  it('renders the features section', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Everything you need for notes/i })).toBeInTheDocument();
  });

  it('renders the download table', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Download/i })).toBeInTheDocument();
  });

  it('renders the plugins marketplace placeholder', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Plugins & Marketplace/i })).toBeInTheDocument();
  });

  it('renders the FAQ section', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /Frequently asked questions/i })).toBeInTheDocument();
  });
});
