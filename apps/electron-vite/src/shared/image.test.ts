import { describe, expect, it } from 'vite-plus/test';

import {
  IMAGE_EXTENSIONS,
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  extensionForMime,
  imageExtension,
  isImageFileName,
  mimeTypeForImage,
} from './image';

describe('IMAGE_EXTENSIONS / IMAGE_MIME_TYPES', () => {
  it('lists every supported extension with a MIME type', () => {
    expect([...IMAGE_EXTENSIONS]).toEqual([
      'png',
      'jpg',
      'jpeg',
      'gif',
      'webp',
      'avif',
      'bmp',
      'svg',
    ]);
    for (const ext of IMAGE_EXTENSIONS) {
      expect(IMAGE_MIME_TYPES[ext]).toMatch(/^image\//);
    }
    expect(IMAGE_MIME_TYPES.svg).toBe('image/svg+xml');
  });

  it('caps a single image at 25 MiB', () => {
    expect(MAX_IMAGE_BYTES).toBe(25 * 1024 * 1024);
  });
});

describe('imageExtension', () => {
  it('returns the lowercased extension', () => {
    expect(imageExtension('photo.png')).toBe('png');
    expect(imageExtension('photo.JPG')).toBe('jpg');
    expect(imageExtension('photo.JpEg')).toBe('jpeg');
    expect(imageExtension('scan.SVG')).toBe('svg');
  });

  it('ignores directories and returns the last extension', () => {
    expect(imageExtension('assets/photo.webp')).toBe('webp');
    expect(imageExtension('C:\\Users\\me\\photo.gif')).toBe('gif');
    expect(imageExtension('archive.tar.png')).toBe('png');
  });

  it('returns null for unknown, missing or dotless names', () => {
    expect(imageExtension('photo.txt')).toBeNull();
    expect(imageExtension('photo')).toBeNull();
    expect(imageExtension('')).toBeNull();
    expect(imageExtension('.png')).toBeNull();
    expect(imageExtension('photo.')).toBeNull();
  });
});

describe('isImageFileName', () => {
  it('accepts supported extensions case-insensitively', () => {
    expect(isImageFileName('a.png')).toBe(true);
    expect(isImageFileName('A.PNG')).toBe(true);
    expect(isImageFileName('b.avif')).toBe(true);
  });

  it('rejects non-images', () => {
    expect(isImageFileName('a.md')).toBe(false);
    expect(isImageFileName('png')).toBe(false);
    expect(isImageFileName('')).toBe(false);
  });
});

describe('mimeTypeForImage', () => {
  it('maps each extension to its MIME type', () => {
    expect(mimeTypeForImage('a.png')).toBe('image/png');
    expect(mimeTypeForImage('a.jpg')).toBe('image/jpeg');
    expect(mimeTypeForImage('a.jpeg')).toBe('image/jpeg');
    expect(mimeTypeForImage('a.gif')).toBe('image/gif');
    expect(mimeTypeForImage('a.webp')).toBe('image/webp');
    expect(mimeTypeForImage('a.avif')).toBe('image/avif');
    expect(mimeTypeForImage('a.bmp')).toBe('image/bmp');
    expect(mimeTypeForImage('a.svg')).toBe('image/svg+xml');
  });

  it('accepts uppercase extensions', () => {
    expect(mimeTypeForImage('IMAGE.PNG')).toBe('image/png');
  });

  it('returns null for non-images', () => {
    expect(mimeTypeForImage('notes.md')).toBeNull();
    expect(mimeTypeForImage('')).toBeNull();
  });
});

describe('extensionForMime', () => {
  it('maps known image MIME types to canonical extensions', () => {
    expect(extensionForMime('image/png')).toBe('png');
    expect(extensionForMime('image/jpeg')).toBe('jpg');
    expect(extensionForMime('image/svg+xml')).toBe('svg');
    expect(extensionForMime('image/bmp')).toBe('bmp');
  });

  it('is case-insensitive and ignores parameters', () => {
    expect(extensionForMime('IMAGE/PNG')).toBe('png');
    expect(extensionForMime('image/png; charset=binary')).toBe('png');
  });

  it('returns null for missing or unknown types', () => {
    expect(extensionForMime(undefined)).toBeNull();
    expect(extensionForMime('')).toBeNull();
    expect(extensionForMime('text/plain')).toBeNull();
    expect(extensionForMime('image/heic')).toBeNull();
  });
});
