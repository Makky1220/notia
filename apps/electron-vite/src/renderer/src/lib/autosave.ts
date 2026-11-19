/**
 * ノート内容の自動保存スケジューラ。
 *
 * - `schedule` は最新の内容だけを `delayMs` 後に保存する。打鍵ごとに
 *   直前の内容を書き込まないため、保存エコーによるファイル監視イベントも
 *   入力が落ち着いたときに 1 回だけ発生する。
 * - 保存予約には `noteId` を捕捉する。ノートを切り替えたときは保留分を
 *   旧ノートへフラッシュするので、旧ノートの内容が新しいノートへ
 *   書き込まれることはない。
 * - 保存基準（最後に保存対象とした内容）を保持し、同じ内容の再保存を
 *   抑止する。
 */

/** 保存先ノート ID と保存する内容。 */
export interface PendingSave {
  noteId: string;
  content: string;
}

/** 実際の保存処理。 */
export type SaveNote = (noteId: string, content: string) => void;

/** 既定のデバウンス時間 (ms)。 */
export const AUTOSAVE_DELAY_MS = 500;

interface PendingEntry extends PendingSave {
  timer: ReturnType<typeof setTimeout>;
}

export class Autosave {
  private pending: PendingEntry | null = null;
  private baseline: PendingSave | null = null;
  private save: SaveNote;

  constructor(
    save: SaveNote,
    private readonly delayMs: number = AUTOSAVE_DELAY_MS,
  ) {
    this.save = save;
  }

  /** 保存処理を差し替える（最新のコールバックを参照するため）。 */
  setSave(save: SaveNote): void {
    this.save = save;
  }

  /** 内容を保存予約する。同じ `(noteId, content)` が予約済みなら何もしない。 */
  schedule(noteId: string, content: string): void {
    const baseline = this.baseline;
    if (
      baseline &&
      baseline.noteId === noteId &&
      baseline.content === content
    ) {
      return;
    }

    this.baseline = { noteId, content };
    this.clearTimer();
    this.pending = {
      noteId,
      content,
      timer: setTimeout(() => {
        this.pending = null;
        this.save(noteId, content);
      }, this.delayMs),
    };
  }

  /**
   * ノート切替時に呼ぶ。旧ノートの保留分をフラッシュし、切り替え先の内容を
   * 保存基準として記録する（読み込んだだけの内容は保存しない）。
   */
  switchTo(noteId: string, content: string): void {
    this.flush();
    this.baseline = { noteId, content };
  }

  /** 保留中の内容があれば即時保存する。 */
  flush(): void {
    const pending = this.pending;
    if (!pending) return;
    this.clearTimer();
    this.save(pending.noteId, pending.content);
  }

  /** 明示保存（Cmd+S）。保留分を捨てて現在の内容を即時保存する。 */
  saveNow(noteId: string, content: string): void {
    this.clearTimer();
    this.baseline = { noteId, content };
    this.save(noteId, content);
  }

  /** 保留分を保存してタイマーを破棄する（アンマウント時に使う）。 */
  dispose(): void {
    this.flush();
  }

  private clearTimer(): void {
    if (!this.pending) return;
    clearTimeout(this.pending.timer);
    this.pending = null;
  }
}
