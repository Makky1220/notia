import { describe, expect, it } from 'vite-plus/test';

import {
  buildNotePathMap,
  getNoteDragId,
  hasNoteDragData,
  isAbsolutePath,
  NOTE_DRAG_MIME,
  noteDragText,
  setNoteDragData,
  toFileUri,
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

function fakeDataTransfer(): {
  dataTransfer: DataTransfer;
  data: Map<string, string>;
} {
  const data = new Map<string, string>();
  const dataTransfer = {
    effectAllowed: 'none',
    get types() {
      return Array.from(data.keys());
    },
    setData: (format: string, value: string) => {
      data.set(format, value);
    },
    getData: (format: string) => data.get(format) ?? '',
  } as unknown as DataTransfer;
  return { dataTransfer, data };
}

describe('setNoteDragData', () => {
  it('writes the path as text/plain and file URI, with copy effect', () => {
    const { dataTransfer, data } = fakeDataTransfer();

    setNoteDragData(dataTransfer, '/Users/me/My Vault/a.md');

    expect(data.get('text/plain')).toBe('/Users/me/My Vault/a.md');
    expect(data.get('text/uri-list')).toBe('file:///Users/me/My%20Vault/a.md');
    expect(dataTransfer.effectAllowed).toBe('copy');
  });

  it('omits text/uri-list when the text is not an absolute path', () => {
    const { dataTransfer, data } = fakeDataTransfer();

    setNoteDragData(dataTransfer, 'README');

    expect(data.get('text/plain')).toBe('README');
    expect(data.has('text/uri-list')).toBe(false);
  });

  it('also carries the note id for internal folder drops', () => {
    const { dataTransfer, data } = fakeDataTransfer();

    setNoteDragData(dataTransfer, '/vault/a.md', 'note-1');

    expect(data.get(NOTE_DRAG_MIME)).toBe('note-1');
    expect(dataTransfer.effectAllowed).toBe('copyMove');
    expect(hasNoteDragData(dataTransfer)).toBe(true);
    expect(getNoteDragId(dataTransfer)).toBe('note-1');
  });

  it('does not mark external text drags as note drags', () => {
    const { dataTransfer } = fakeDataTransfer();

    setNoteDragData(dataTransfer, '/vault/a.md');

    expect(hasNoteDragData(dataTransfer)).toBe(false);
    expect(getNoteDragId(dataTransfer)).toBeNull();
  });
});
