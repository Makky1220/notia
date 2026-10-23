import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { MAX_IMAGE_BYTES } from '#shared/image';

import {
  ASSETS_DIR,
  assetRelPathFromUrl,
  attachImage,
  readAsset,
  sanitizeImageName,
} from './assets';

let root: string;
let outside: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-assets-'));
  outside = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-assets-outside-'));
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
  await fs.rm(outside, { recursive: true, force: true });
});

function bufferOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

async function writeFileAt(
  dir: string,
  rel: string,
  content: string | Uint8Array,
): Promise<string> {
  const abs = path.join(dir, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content);
  return abs;
}

describe('ASSETS_DIR', () => {
  it('is the vault-relative assets folder', () => {
    expect(ASSETS_DIR).toBe('assets');
  });
});

describe('sanitizeImageName', () => {
  it('keeps only the basename and replaces invalid characters', () => {
    expect(sanitizeImageName('C:\\Users\\me\\a:b*c?.png')).toBe('a-b-c-');
    expect(sanitizeImageName('../../photo.png')).toBe('photo');
    expect(sanitizeImageName('a/b:c*d?.png')).toBe('b-c-d-');
  });

  it('keeps unicode and inner spaces, trimming dots and spaces at the edges', () => {
    expect(sanitizeImageName('  会議 メモ .png')).toBe('会議 メモ');
    expect(sanitizeImageName('.hidden.png')).toBe('hidden');
  });

  it('falls back when nothing usable remains', () => {
    expect(sanitizeImageName('', 'pasted-image')).toBe('pasted-image');
    expect(sanitizeImageName('   ', 'image')).toBe('image');
    expect(sanitizeImageName('...png', 'image')).toBe('image');
  });

  it('caps the stem at 120 characters', () => {
    expect(sanitizeImageName('x'.repeat(300)).length).toBe(120);
  });
});

describe('attachImage (data)', () => {
  it('creates assets/ on first insertion and writes the bytes', async () => {
    const result = await attachImage(root, {
      name: 'pic.png',
      data: bufferOf('hello'),
    });

    expect(result).toEqual({ relPath: 'assets/pic.png', linked: false });
    expect(await fs.readdir(path.join(root, ASSETS_DIR))).toEqual(['pic.png']);
    expect(
      await fs.readFile(path.join(root, ASSETS_DIR, 'pic.png'), 'utf-8'),
    ).toBe('hello');
    // No .gitkeep and no leftover temp file.
    expect((await fs.readdir(root)).sort()).toEqual([ASSETS_DIR]);
  });

  it('infers the extension from MIME and falls back to pasted-image', async () => {
    const result = await attachImage(root, {
      mime: 'image/png',
      data: bufferOf('clipboard'),
    });

    expect(result).toEqual({
      relPath: 'assets/pasted-image.png',
      linked: false,
    });
  });

  it('prefers the name extension over MIME', async () => {
    const result = await attachImage(root, {
      name: 'photo.JPG',
      mime: 'image/png',
      data: bufferOf('x'),
    });

    expect(result.relPath).toBe('assets/photo.jpg');
  });

  it('numbers duplicate names case-insensitively', async () => {
    const first = await attachImage(root, {
      name: 'note.png',
      data: bufferOf('1'),
    });
    const second = await attachImage(root, {
      name: 'Note.PNG',
      data: bufferOf('2'),
    });
    const third = await attachImage(root, {
      name: 'note.png',
      data: bufferOf('3'),
    });

    expect([first.relPath, second.relPath, third.relPath]).toEqual([
      'assets/note.png',
      'assets/Note (2).png',
      'assets/note (3).png',
    ]);
    expect(
      await fs.readFile(path.join(root, 'assets/note (2).png'), 'utf-8'),
    ).toBe('2');
  });

  it('numbers duplicate names attached concurrently', async () => {
    const results = await Promise.all(
      ['1', '2', '3'].map((content) =>
        attachImage(root, {
          name: 'same.png',
          data: bufferOf(content),
        }),
      ),
    );

    const relPaths = results.map((result) => result.relPath).sort();
    expect(relPaths).toEqual([
      'assets/same (2).png',
      'assets/same (3).png',
      'assets/same.png',
    ]);

    const contents = await Promise.all(
      relPaths.map((relPath) => fs.readFile(path.join(root, relPath), 'utf-8')),
    );
    expect(contents.sort()).toEqual(['1', '2', '3']);
  });

  it('keeps unicode and spaces in the stored name', async () => {
    const result = await attachImage(root, {
      name: '会議 メモ.png',
      data: bufferOf('x'),
    });

    expect(result.relPath).toBe('assets/会議 メモ.png');
    expect((await fs.readdir(path.join(root, ASSETS_DIR))).sort()).toEqual([
      '会議 メモ.png',
    ]);
  });

  it('caps long names at 120 characters', async () => {
    const result = await attachImage(root, {
      name: `${'x'.repeat(200)}.png`,
      data: bufferOf('x'),
    });

    expect(result.relPath).toBe(`assets/${'x'.repeat(120)}.png`);
  });

  it('rejects empty data', async () => {
    await expect(
      attachImage(root, { name: 'empty.png', data: new ArrayBuffer(0) }),
    ).rejects.toThrow(/empty/);
  });

  it('rejects data without a recognised name extension or MIME', async () => {
    await expect(
      attachImage(root, { name: 'notes.txt', data: bufferOf('x') }),
    ).rejects.toThrow(/unsupported image type/);
    await expect(attachImage(root, { data: bufferOf('x') })).rejects.toThrow(
      /unsupported image type/,
    );
  });

  it('rejects an input with neither sourcePath nor data', async () => {
    await expect(attachImage(root, {})).rejects.toThrow(
      /requires sourcePath or data/,
    );
  });
});

describe('attachImage (sourcePath)', () => {
  it('copies a file from outside the vault into assets/', async () => {
    const source = await writeFileAt(outside, 'photo.PNG', 'outside-bytes');

    const result = await attachImage(root, { sourcePath: source });

    expect(result).toEqual({ relPath: 'assets/photo.png', linked: false });
    expect(
      await fs.readFile(path.join(root, 'assets/photo.png'), 'utf-8'),
    ).toBe('outside-bytes');
    // The original is untouched.
    expect(await fs.readFile(source, 'utf-8')).toBe('outside-bytes');
  });

  it('links images already inside the vault without copying', async () => {
    const source = await writeFileAt(root, 'notes/existing.png', 'inside');

    const result = await attachImage(root, { sourcePath: source });

    expect(result).toEqual({ relPath: 'notes/existing.png', linked: true });
    await expect(fs.stat(path.join(root, ASSETS_DIR))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    expect(await fs.readdir(path.join(root, 'notes'))).toEqual([
      'existing.png',
    ]);
  });

  it('copies a symlink inside the vault whose target is outside', async () => {
    const target = await writeFileAt(outside, 'target.png', 'outside');
    const link = path.join(root, 'linked.png');
    try {
      await fs.symlink(target, link);
    } catch {
      // Symlinks may be unavailable (e.g. unprivileged Windows); the
      // outside-target rejection below still covers the read path.
      return;
    }

    const result = await attachImage(root, { sourcePath: link });

    expect(result.linked).toBe(false);
    expect(result.relPath).toBe('assets/linked.png');
    expect(
      await fs.readFile(path.join(root, 'assets/linked.png'), 'utf-8'),
    ).toBe('outside');
  });

  it('rejects a non-image source', async () => {
    const source = await writeFileAt(outside, 'notes.md', '# nope');

    await expect(attachImage(root, { sourcePath: source })).rejects.toThrow(
      /unsupported image type/,
    );
  });

  it('rejects a missing source', async () => {
    await expect(
      attachImage(root, { sourcePath: path.join(outside, 'gone.png') }),
    ).rejects.toThrow(/not found/);
  });

  it('rejects a source larger than 25 MiB', async () => {
    const source = path.join(outside, 'huge.png');
    await fs.writeFile(source, '');
    await fs.truncate(source, MAX_IMAGE_BYTES + 1);

    await expect(attachImage(root, { sourcePath: source })).rejects.toThrow(
      /25 MiB/,
    );
    await expect(fs.stat(path.join(root, ASSETS_DIR))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });
});

describe('readAsset', () => {
  it('returns the bytes and inferred MIME type', async () => {
    await writeFileAt(root, 'assets/pic.PNG', Buffer.from('image-bytes'));

    const asset = await readAsset(root, 'assets/pic.PNG');

    expect(asset.mime).toBe('image/png');
    expect(asset.data.toString('utf-8')).toBe('image-bytes');
  });

  it('rejects an empty path', async () => {
    await expect(readAsset(root, '')).rejects.toThrow(/empty/);
  });

  it('rejects traversal and absolute paths', async () => {
    await expect(readAsset(root, '../secret.png')).rejects.toThrow(
      /must not contain|escapes/,
    );
    await expect(readAsset(root, path.join(root, 'a.png'))).rejects.toThrow(
      /relative/,
    );
  });

  it('rejects non-image extensions', async () => {
    await writeFileAt(root, 'assets/notes.md', '# nope');

    await expect(readAsset(root, 'assets/notes.md')).rejects.toThrow(
      /unsupported image type/,
    );
  });

  it('rejects a missing file', async () => {
    await expect(readAsset(root, 'assets/gone.png')).rejects.toThrow(/ENOENT/);
  });

  it('rejects a symlink pointing outside the vault', async (ctx) => {
    const target = await writeFileAt(outside, 'secret.png', 'secret');
    const link = path.join(root, 'assets', 'leak.png');
    await fs.mkdir(path.dirname(link), { recursive: true });
    try {
      await fs.symlink(target, link);
    } catch {
      ctx.skip();
      return;
    }

    await expect(readAsset(root, 'assets/leak.png')).rejects.toThrow(
      /escapes the vault root/,
    );
  });

  it('serves a symlink whose real target stays inside the vault', async (ctx) => {
    await writeFileAt(root, 'assets/real.png', 'inside');
    const link = path.join(root, 'assets', 'alias.png');
    try {
      await fs.symlink(path.join(root, 'assets', 'real.png'), link);
    } catch {
      ctx.skip();
      return;
    }

    const asset = await readAsset(root, 'assets/alias.png');

    expect(asset.data.toString('utf-8')).toBe('inside');
  });
});

describe('assetRelPathFromUrl', () => {
  it('parses note-asset://vault/<path>', () => {
    expect(assetRelPathFromUrl('note-asset://vault/assets/a.png')).toBe(
      'assets/a.png',
    );
    expect(assetRelPathFromUrl('note-asset://vault/assets/my%20pic.png')).toBe(
      'assets/my pic.png',
    );
  });

  it('rejects other schemes and hosts', () => {
    expect(assetRelPathFromUrl('file://vault/assets/a.png')).toBeNull();
    expect(assetRelPathFromUrl('https://vault/assets/a.png')).toBeNull();
    expect(assetRelPathFromUrl('note-asset://other/assets/a.png')).toBeNull();
    expect(assetRelPathFromUrl('note-asset:///assets/a.png')).toBeNull();
  });

  it('rejects empty urls, empty paths and not-a-url input', () => {
    expect(assetRelPathFromUrl('')).toBeNull();
    expect(assetRelPathFromUrl('not a url')).toBeNull();
    expect(assetRelPathFromUrl('note-asset://vault')).toBeNull();
    expect(assetRelPathFromUrl('note-asset://vault/')).toBeNull();
  });

  it('normalizes dot segments and rejects encoded traversal', () => {
    // WHATWG URL collapses both plain and percent-encoded dot segments, so
    // the result is still a path inside the vault.
    expect(assetRelPathFromUrl('note-asset://vault/../secret.png')).toBe(
      'secret.png',
    );
    expect(assetRelPathFromUrl('note-asset://vault/%2e%2e/secret.png')).toBe(
      'secret.png',
    );
    // An encoded slash survives parsing and can re-introduce `..`, which is
    // rejected here (and by `readAsset` regardless).
    expect(
      assetRelPathFromUrl('note-asset://vault/assets%2F..%2Fsecret.png'),
    ).toBeNull();
  });
});
