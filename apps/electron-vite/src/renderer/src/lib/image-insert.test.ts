import { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vite-plus/test';

import {
  attachInputForFile,
  imageFilesFrom,
  insertImages,
  markdownForImage,
} from './image-insert';

interface DispatchSpec {
  changes: { from: number; insert: string };
  selection: { anchor: number; head: number };
}

interface FakeView {
  view: EditorView;
  dispatches: DispatchSpec[];
  focusCalls: () => number;
}

/** Minimal EditorView backed by a real EditorState. */
function makeView(doc: string, cursor = doc.length): FakeView {
  let state = EditorState.create({
    doc,
    selection: { anchor: cursor },
  });
  let focusCalls = 0;
  const dispatches: DispatchSpec[] = [];

  const view = {
    get state() {
      return state;
    },
    dispatch: (spec: DispatchSpec) => {
      dispatches.push(spec);
      state = state.update(spec).state;
    },
    focus: () => {
      focusCalls += 1;
    },
    dom: { isConnected: true },
  } as unknown as EditorView;

  return { view, dispatches, focusCalls: () => focusCalls };
}

describe('markdownForImage', () => {
  it('builds alt text from the file stem and keeps plain paths as-is', () => {
    expect(markdownForImage('assets/photo.png')).toBe(
      '![photo](assets/photo.png)',
    );
  });

  it('encodes spaces in the destination', () => {
    expect(markdownForImage('assets/my photo.png')).toBe(
      '![my photo](assets/my%20photo.png)',
    );
  });

  it('encodes Japanese file names', () => {
    expect(markdownForImage('assets/会議 メモ.png')).toBe(
      '![会議 メモ](assets/%E4%BC%9A%E8%AD%B0%20%E3%83%A1%E3%83%A2.png)',
    );
  });

  it('encodes parentheses so an unmatched one cannot close the destination', () => {
    expect(markdownForImage('assets/pic (2).png')).toBe(
      '![pic (2)](assets/pic%20%282%29.png)',
    );
    expect(markdownForImage('assets/photo).png')).toBe(
      '![photo)](assets/photo%29.png)',
    );
  });

  it('percent-decodes the alt text before encoding the destination', () => {
    // The destination always encodes its raw segments, so an input that is
    // already percent-encoded is encoded again; the alt uses the decoded name.
    expect(
      markdownForImage('assets/%E4%BC%9A%E8%AD%B0%20%E3%83%A1%E3%83%A2.png'),
    ).toBe(
      '![会議 メモ](assets/%25E4%25BC%259A%25E8%25AD%25B0%2520%25E3%2583%25A1%25E3%2583%25A2.png)',
    );
  });

  it('strips bracket and line-break characters from the alt text', () => {
    expect(markdownForImage('assets/[draft].png')).toBe(
      '![draft](assets/%5Bdraft%5D.png)',
    );
    expect(markdownForImage('assets/a\nb.png')).toBe('![ab](assets/a%0Ab.png)');
  });

  it('falls back to "image" when the stem is empty', () => {
    expect(markdownForImage('assets/.png')).toBe('![image](assets/.png)');
    expect(markdownForImage('')).toBe('![image]()');
  });

  it('keeps the raw stem when a path segment is not percent-decodable', () => {
    expect(markdownForImage('assets/100%.png')).toBe(
      '![100%](assets/100%25.png)',
    );
  });
});

describe('insertImages', () => {
  it('inserts at the selection head and moves the caret after the text', () => {
    const { view, dispatches, focusCalls } = makeView('hello', 5);
    const snippet = '![a](assets/a.png)';

    expect(insertImages(view, ['assets/a.png'])).toBe(true);

    expect(view.state.doc.toString()).toBe(`hello${snippet}`);
    expect(dispatches).toHaveLength(1);
    expect(dispatches[0].changes.from).toBe(5);
    expect(dispatches[0].selection).toEqual({
      anchor: 5 + snippet.length,
      head: 5 + snippet.length,
    });
    expect(focusCalls()).toBe(1);
  });

  it('inserts multiple images joined by a newline in order', () => {
    const { view, dispatches } = makeView('abc', 1);
    const expected = '![a](assets/a.png)\n![b](assets/b.png)';

    expect(insertImages(view, ['assets/a.png', 'assets/b.png'])).toBe(true);

    expect(view.state.doc.toString()).toBe(`a${expected}bc`);
    expect(dispatches[0].changes.insert).toBe(expected);
  });

  it('honours an explicit position', () => {
    const { view } = makeView('hello', 5);

    expect(insertImages(view, ['assets/a.png'], 0)).toBe(true);
    expect(view.state.doc.toString()).toBe('![a](assets/a.png)hello');
  });

  it('clamps a position beyond the document to the end', () => {
    const { view, dispatches } = makeView('abc');

    expect(insertImages(view, ['assets/a.png'], 999)).toBe(true);

    expect(dispatches[0].changes.from).toBe(3);
    expect(view.state.doc.toString()).toBe('abc![a](assets/a.png)');
  });

  it('returns false when there is nothing to insert', () => {
    const { view, dispatches, focusCalls } = makeView('abc');

    expect(insertImages(view, [])).toBe(false);
    expect(insertImages(view, [''])).toBe(false);
    expect(dispatches).toHaveLength(0);
    expect(focusCalls()).toBe(0);
  });

  it('returns false when the editor view is detached', () => {
    const { view, dispatches } = makeView('abc');
    (view.dom as { isConnected: boolean }).isConnected = false;

    expect(insertImages(view, ['assets/a.png'])).toBe(false);
    expect(dispatches).toHaveLength(0);
  });
});

function fileOf(bytes: BlobPart[], name: string, type: string): File {
  return new File(bytes, name, { type });
}

describe('imageFilesFrom', () => {
  it('keeps image files and drops non-images', () => {
    const png = fileOf(['png'], 'a.png', 'image/png');
    const text = fileOf(['text'], 'notes.txt', 'text/plain');

    expect(
      imageFilesFrom({ files: [png, text] } as unknown as DataTransfer),
    ).toEqual([png]);
  });

  it('accepts an empty-named clipboard image by MIME type', () => {
    const clipboard = fileOf(['png'], '', 'image/png');
    const text = fileOf(['text'], '', 'text/plain');

    expect(
      imageFilesFrom({ files: [clipboard, text] } as unknown as DataTransfer),
    ).toEqual([clipboard]);
  });

  it('returns an empty list for missing payloads', () => {
    expect(imageFilesFrom(null)).toEqual([]);
    expect(imageFilesFrom(undefined)).toEqual([]);
  });
});

describe('attachInputForFile', () => {
  it('uses the filesystem path when one is available', async () => {
    const file = fileOf(['png'], 'photo.png', 'image/png');

    await expect(
      attachInputForFile(file, () => '/vault/photo.png'),
    ).resolves.toEqual({
      name: 'photo.png',
      sourcePath: '/vault/photo.png',
    });
  });

  it('falls back to bytes and MIME type when no path is available', async () => {
    const file = fileOf(['png'], 'pasted.png', 'image/png');

    const input = await attachInputForFile(file, () => '');

    expect(input.name).toBe('pasted.png');
    expect(input.mime).toBe('image/png');
    expect(input.sourcePath).toBeUndefined();
    expect(input.data).toBeInstanceOf(ArrayBuffer);
    expect(new TextDecoder().decode(input.data)).toBe('png');
  });

  it('falls back to bytes when path lookup throws', async () => {
    const file = fileOf(['png'], 'pasted.png', 'image/png');

    const input = await attachInputForFile(file, () => {
      throw new Error('no path');
    });

    expect(input.sourcePath).toBeUndefined();
    expect(input.data).toBeInstanceOf(ArrayBuffer);
  });
});
