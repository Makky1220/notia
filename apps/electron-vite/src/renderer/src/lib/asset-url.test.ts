import { describe, expect, it } from 'vite-plus/test';

import { toAssetUrl } from './asset-url';

describe('toAssetUrl', () => {
  it('maps vault-relative paths to the note-asset protocol', () => {
    expect(toAssetUrl('assets/photo.png')).toBe(
      'note-asset://vault/assets/photo.png',
    );
  });

  it('percent-encodes spaces', () => {
    expect(toAssetUrl('assets/my photo.png')).toBe(
      'note-asset://vault/assets/my%20photo.png',
    );
  });

  it('keeps already percent-encoded UTF-8 paths single-encoded', () => {
    expect(toAssetUrl('assets/%E4%BC%9A%E8%AD%B0.png')).toBe(
      'note-asset://vault/assets/%E4%BC%9A%E8%AD%B0.png',
    );
  });

  it('normalizes ./ and leading / relative paths', () => {
    expect(toAssetUrl('./assets/photo.png')).toBe(
      'note-asset://vault/assets/photo.png',
    );
    expect(toAssetUrl('/assets/photo.png')).toBe(
      'note-asset://vault/assets/photo.png',
    );
  });

  it('resolves .. against the vault root', () => {
    expect(toAssetUrl('../secret.png')).toBe('note-asset://vault/secret.png');
    expect(toAssetUrl('assets/../photo.png')).toBe(
      'note-asset://vault/photo.png',
    );
  });

  it('trims surrounding whitespace before resolving', () => {
    expect(toAssetUrl('  assets/photo.png  ')).toBe(
      'note-asset://vault/assets/photo.png',
    );
  });

  it('leaves http(s) URLs unchanged', () => {
    expect(toAssetUrl('https://placehold.co/600x400/png')).toBe(
      'https://placehold.co/600x400/png',
    );
    expect(toAssetUrl('http://example.com/a.png')).toBe(
      'http://example.com/a.png',
    );
  });

  it('leaves data URLs unchanged', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    expect(toAssetUrl(dataUrl)).toBe(dataUrl);
  });

  it('is idempotent for note-asset URLs', () => {
    const url = 'note-asset://vault/assets/photo.png';
    expect(toAssetUrl(url)).toBe(url);
    expect(toAssetUrl(toAssetUrl('assets/photo.png'))).toBe(url);
  });

  it('leaves protocol-relative and fragment-only references unchanged', () => {
    expect(toAssetUrl('//cdn.example.com/a.png')).toBe(
      '//cdn.example.com/a.png',
    );
    expect(toAssetUrl('#diagram')).toBe('#diagram');
  });

  it('returns empty and whitespace-only input unchanged', () => {
    expect(toAssetUrl('')).toBe('');
    expect(toAssetUrl('   ')).toBe('   ');
  });

  it('returns malformed input unchanged when parsing fails', () => {
    expect(toAssetUrl('http://[')).toBe('http://[');
  });
});
