import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';

import { Autosave } from './autosave';

describe('Autosave', () => {
  let saves: Array<[string, string]>;
  let autosave: Autosave;

  const save = (noteId: string, content: string): void => {
    saves.push([noteId, content]);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    saves = [];
    autosave = new Autosave(save, 500);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('連続入力では最新の内容だけをデバウンス後に 1 回保存する', () => {
    autosave.schedule('note-1', 'a');
    vi.advanceTimersByTime(100);
    autosave.schedule('note-1', 'ab');
    vi.advanceTimersByTime(100);
    autosave.schedule('note-1', 'abc');

    expect(saves).toEqual([]);

    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'abc']]);
  });

  it('同じ内容の再スケジュールでは保存しない', () => {
    autosave.schedule('note-1', 'hello');
    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'hello']]);

    autosave.schedule('note-1', 'hello');
    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'hello']]);
  });

  it('ノート切替時は保留分を旧ノートへ保存し、新ノートは保存しない', () => {
    autosave.schedule('note-1', 'draft');
    autosave.switchTo('note-2', 'loaded');

    expect(saves).toEqual([['note-1', 'draft']]);

    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'draft']]);

    // 読み込んだだけの内容は保存基準なので再保存しない
    autosave.schedule('note-2', 'loaded');
    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'draft']]);
  });

  it('ノート切替後の編集は新ノートへ保存する', () => {
    autosave.switchTo('note-2', 'loaded');
    autosave.schedule('note-2', 'edited');

    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-2', 'edited']]);
  });

  it('flush は保留分を即時保存し、二重保存しない', () => {
    autosave.schedule('note-1', 'pending');
    autosave.flush();
    expect(saves).toEqual([['note-1', 'pending']]);

    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'pending']]);
  });

  it('saveNow は保留分を捨てて現在の内容を保存する', () => {
    autosave.schedule('note-1', 'old');
    autosave.saveNow('note-1', 'new');
    expect(saves).toEqual([['note-1', 'new']]);

    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'new']]);
  });

  it('dispose は保留分を保存する', () => {
    autosave.schedule('note-1', 'unsaved');
    autosave.dispose();
    expect(saves).toEqual([['note-1', 'unsaved']]);

    vi.advanceTimersByTime(500);
    expect(saves).toEqual([['note-1', 'unsaved']]);
  });
});
