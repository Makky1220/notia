import { describe, expect, it } from 'vite-plus/test';

import {
  buildNotePathMap,
  isAbsolutePath,
  noteDragText,
  solidBackground,
  toFileUri,
  truncateToWidth,
} from './note-drag';

describe('buildNotePathMap', () => {
  it('maps note ids to absolute paths', () => {
    const map = buildNotePathMap([
      { id: 'a', path: '/vault/a.md' },
      { id: 'b', path: '/vault/folder/b.md' },
    ]);

    expect(map.get('a')).toBe('/vault/a.md');
    expect(map.get('b')).toBe('/vault/folder/b.md');
    expect(map.get('missing')).toBeUndefined();
  });
});

describe('isAbsolutePath', () => {
  it('accepts POSIX, Windows drive, and UNC paths', () => {
    expect(isAbsolutePath('/Users/me/vault/a.md')).toBe(true);
    expect(isAbsolutePath('C:\\vault\\a.md')).toBe(true);
    expect(isAbsolutePath('C:/vault/a.md')).toBe(true);
    expect(isAbsolutePath('\\\\server\\share\\a.md')).toBe(true);
  });

  it('rejects vault-relative paths and titles', () => {
    expect(isAbsolutePath('folder/a.md')).toBe(false);
    expect(isAbsolutePath('a.md')).toBe(false);
  });
});

describe('noteDragText', () => {
  it('prefers the absolute path', () => {
    expect(noteDragText('/vault/a.md', 'a')).toBe('/vault/a.md');
  });

  it('falls back to the title when the path is missing or blank', () => {
    expect(noteDragText(undefined, 'Untitled')).toBe('Untitled');
    expect(noteDragText('   ', 'Untitled')).toBe('Untitled');
  });
});

describe('toFileUri', () => {
  it('builds a file URI from a POSIX path', () => {
    expect(toFileUri('/vault/a.md')).toBe('file:///vault/a.md');
  });

  it('encodes spaces and reserved characters per segment', () => {
    expect(toFileUri('/Users/me/My Vault/a#1.md')).toBe(
      'file:///Users/me/My%20Vault/a%231.md',
    );
  });

  it('keeps Windows drive letters unencoded', () => {
    expect(toFileUri('C:\\vault\\a.md')).toBe('file:///C:/vault/a.md');
  });
});

describe('truncateToWidth', () => {
  // 1 文字 10px として測る。
  const measure = (text: string): number => text.length * 10;

  it('keeps text that already fits', () => {
    expect(truncateToWidth(measure, 'hello', 100)).toBe('hello');
  });

  it('appends an ellipsis when the text is too wide', () => {
    expect(truncateToWidth(measure, 'abcdefghij', 60)).toBe('abcde…');
  });
});

describe('solidBackground', () => {
  it('keeps opaque colors', () => {
    expect(solidBackground('rgb(20, 20, 20)', '#2b2b2b')).toBe(
      'rgb(20, 20, 20)',
    );
  });

  it('replaces transparent backgrounds', () => {
    expect(solidBackground('rgba(0, 0, 0, 0)', '#2b2b2b')).toBe('#2b2b2b');
    expect(solidBackground('transparent', '#2b2b2b')).toBe('#2b2b2b');
    expect(solidBackground('', '#2b2b2b')).toBe('#2b2b2b');
  });
});
