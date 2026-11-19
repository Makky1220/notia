import { describe, expect, it } from 'vite-plus/test';

import { externalContentAction } from './external-note-sync';

describe('externalContentAction', () => {
  it('ディスク内容が表示内容と同じなら保存エコーとして扱う', () => {
    expect(
      externalContentAction({
        current: 'saved text',
        lastSaved: 'saved text',
        disk: 'saved text',
      }),
    ).toBe('sync-baseline');
  });

  it('保存済みの内容とディスクが異なり、未編集なら反映する', () => {
    expect(
      externalContentAction({
        current: 'saved text',
        lastSaved: 'saved text',
        disk: 'edited elsewhere',
      }),
    ).toBe('apply');
  });

  it('未保存の編集がある間はディスク内容を反映しない', () => {
    expect(
      externalContentAction({
        current: 'saved text with typing',
        lastSaved: 'saved text',
        disk: 'edited elsewhere',
      }),
    ).toBe('ignore');
  });

  it('古い保存エコー（ディスクが編集前の内容）は反映しない', () => {
    expect(
      externalContentAction({
        current: 'saved text with typing',
        lastSaved: 'saved text',
        disk: 'saved text',
      }),
    ).toBe('ignore');
  });

  it('未保存の編集がディスク内容と一致したら基準だけ同期する', () => {
    expect(
      externalContentAction({
        current: 'edited elsewhere',
        lastSaved: 'saved text',
        disk: 'edited elsewhere',
      }),
    ).toBe('sync-baseline');
  });
});
