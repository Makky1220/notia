import { BrowserWindow } from 'electron';
import type { DatabaseSync } from 'node:sqlite';

import { isSyncEntity } from '@note-app/sync-contract';
import type {
  PullResponse,
  PushResponse,
  SyncChange,
  SyncEntity,
  SyncEntityRow,
  SyncNoteTagRow,
  SyncSendRow,
  SyncStatus,
} from '@note-app/sync-contract';
import { AUTH_BASE_URL, getRequestCookie } from '../auth/auth-client';
import {
  applyRemoteRow,
  clearOutbox,
  getSyncMeta,
  listNoteIdsByTag,
  listOutbox,
  localSettingsPayload,
  LOCAL_SETTINGS_ID,
  rowSnapshot,
  setSyncMeta,
  shouldApplyRemoteRow,
  sweepOrphanNoteTags,
  type OutboxEntry,
} from './sync-store';

const PUSH_DEBOUNCE_MS = 2500;
const PULL_THROTTLE_MS = 30_000;
const MAX_BACKOFF_MS = 60_000;
const META_SERVER_SEQ = 'server_seq';

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

/**
 * ローカル SQLite をソース・オブ・トゥルースにした同期エンジン。
 * - outbox で dirty 追跡し、ローカル変更は debounce 後 push
 * - pull はサーバーの変更ログ (changes / seq カーソル) を適用
 * - LWW: push 時にサーバーが「新しい」と判定した行は rejected として返り、
 *   クライアントはサーバー版をローカルへ上書き（サーバー勝ち）。pull でも
 *   updated_at 比較（shouldApplyRemoteRow）で古い行を弾く
 * - 未ログインなら何もしない（outbox に dirty が残り、ログイン後に同期）
 */
export class SyncEngine {
  private status: SyncStatus = {
    state: 'signed-out',
    accountName: null,
    signedInAsEmail: null,
    lastSyncedAt: null,
    error: null,
  };
  private pushTimer: NodeJS.Timeout | undefined;
  private retryTimer: NodeJS.Timeout | undefined;
  private syncing = false;
  private backoffMs = 1000;
  private lastPullAt = 0;

  constructor(private readonly db: DatabaseSync) {}

  getStatus(): SyncStatus {
    return this.status;
  }

  dispose(): void {
    if (this.pushTimer) clearTimeout(this.pushTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.pushTimer = undefined;
    this.retryTimer = undefined;
  }

  /** 認証状態の変化（ログイン or ログアウト）を通知して即時同期する。 */
  onAuthChanged(): void {
    this.backoffMs = 1000;
    this.lastPullAt = 0;
    if (!this.hasSession()) {
      this.setState({
        state: 'signed-out',
        accountName: null,
        signedInAsEmail: null,
        error: null,
      });
      return;
    }
    void this.sync();
  }

  /** ローカル変更を検知したら debounce して push をスケジュール。 */
  notifyLocalChange(): void {
    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushTimer = undefined;
      void this.pushSilently();
    }, PUSH_DEBOUNCE_MS);
  }

  /** ウィンドウフォーカス時の差分取り込み（throttle 付き）。 */
  notifyWindowFocused(): void {
    const now = Date.now();
    if (now - this.lastPullAt < PULL_THROTTLE_MS) return;
    this.lastPullAt = now;
    void this.sync().catch((error: unknown) => this.noteFailure(error));
  }

  /** push のみ（ローカル変更の即時反映向け）。 */
  private async pushSilently(): Promise<void> {
    try {
      if (!this.hasSession()) {
        this.setState({
          state: 'signed-out',
          accountName: null,
          signedInAsEmail: null,
        });
        return;
      }
      await this.pushInternal();
      this.backoffMs = 1000;
      this.setState({ state: 'idle', error: null, lastSyncedAt: Date.now() });
    } catch (error) {
      this.noteFailure(error);
    }
  }

  /** pull → push の順で完全同期。エラーは内部で処理し状態を更新する。 */
  async sync(): Promise<void> {
    if (this.syncing) return;
    this.syncing = true;
    try {
      if (!this.hasSession()) {
        this.setState({
          state: 'signed-out',
          accountName: null,
          signedInAsEmail: null,
        });
        return;
      }
      await this.pullInternal();
      await this.pushInternal();
      this.backoffMs = 1000;
      this.setState({ state: 'idle', error: null, lastSyncedAt: Date.now() });
    } catch (error) {
      this.noteFailure(error);
    } finally {
      this.syncing = false;
    }
  }

  /** 手動「今すぐ同期」用。 */
  async pull(): Promise<SyncStatus> {
    if (this.syncing) return this.status;
    this.syncing = true;
    try {
      if (!this.hasSession()) {
        this.setState({
          state: 'signed-out',
          accountName: null,
          signedInAsEmail: null,
        });
        return this.status;
      }
      await this.pullInternal();
      await this.pushInternal();
      this.setState({ state: 'idle', error: null, lastSyncedAt: Date.now() });
    } catch (error) {
      this.noteFailure(error);
    } finally {
      this.syncing = false;
    }
    return this.status;
  }

  private hasSession(): boolean {
    return getRequestCookie() !== null;
  }

  private setState(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch };
    broadcast('sync:status', this.status);
  }

  private noteFailure(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    if (this.status.state === 'signed-out') return;
    const isNetwork =
      message.includes('fetch failed') ||
      message.includes('ECONN') ||
      message.includes('network');
    this.setState({ state: isNetwork ? 'offline' : 'error', error: message });
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      if (this.hasSession()) {
        void this.sync().catch((e: unknown) => this.noteFailure(e));
      }
    }, this.backoffMs);
    this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
  }

  private onUnauthorized(): void {
    this.setState({
      state: 'signed-out',
      accountName: null,
      signedInAsEmail: null,
      error: 'セッションが失効しました。再度サインインしてください。',
    });
  }

  private async pullInternal(): Promise<void> {
    const cookie = getRequestCookie();
    if (!cookie) return;
    let since = Number(getSyncMeta(this.db, META_SERVER_SEQ) ?? '0') || 0;

    const noteIds: string[] = [];
    let settingsChanged = false;
    let tagsChanged = false;
    const tagNoteIds: string[] = [];

    // サーバーの pull 窓（LIMIT 1000）を超えるバックログを取りこぼさないよう、
    // 1 ページが満杯の間 since を進めて再取得する。
    // 上限を設け、since が進まない異常時は打ち切る。
    const MAX_PULL_PAGES = 100;
    for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
      const res = await fetch(`${AUTH_BASE_URL}/api/sync/pull?since=${since}`, {
        headers: { cookie, accept: 'application/json' },
      });
      if (res.status === 401) {
        this.onUnauthorized();
        return;
      }
      if (!res.ok) {
        throw new Error(`sync pull failed: HTTP ${res.status}`);
      }
      const data = (await res.json()) as PullResponse;

      const changed = this.applyChanges(data.changes);
      noteIds.push(...changed.noteIds);
      settingsChanged ||= changed.settingsChanged;
      tagsChanged ||= changed.tagsChanged;
      tagNoteIds.push(...changed.tagNoteIds);

      if (data.nextSeq <= since) break; // カーソルが進まない＝異常打ち切り
      since = data.nextSeq;
      if (data.changes.length < 1000) break; // 最終ページ
    }

    setSyncMeta(this.db, META_SERVER_SEQ, String(since));
    // purge により参照先 note が消えた note_tags を掃除する（軽量）。
    sweepOrphanNoteTags(this.db);
    if (noteIds.length > 0) {
      broadcast('sync:notes-changed', noteIds);
    }
    if (settingsChanged) {
      broadcast('sync:settings-changed', localSettingsPayload(this.db));
    }
    if (tagsChanged) {
      broadcast('sync:tags-changed', { noteIds: tagNoteIds });
    }
    await this.refreshAccount(cookie);
  }

  private async pushInternal(): Promise<void> {
    const cookie = getRequestCookie();
    if (!cookie) return;
    const queued = listOutbox(this.db);
    if (queued.length === 0) return;

    const rows: SyncSendRow[] = [];
    for (const { entity, entity_id } of queued) {
      const row = rowSnapshot(this.db, entity, entity_id);
      if (row) rows.push({ entity, row });
    }
    if (rows.length === 0) {
      clearOutbox(this.db, queued);
      return;
    }

    const res = await fetch(`${AUTH_BASE_URL}/api/sync/push`, {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ rows }),
    });
    if (res.status === 401) {
      this.onUnauthorized();
      return;
    }
    if (!res.ok) {
      throw new Error(`sync push failed: HTTP ${res.status}`);
    }
    const data = (await res.json()) as PushResponse;

    // rejected（サーバー勝ち）→ サーバー版をローカルに上書き適用してから outbox 除去
    for (const rejected of data.rejected) {
      applyRemoteRow(this.db, rejected.entity, rejected.row);
    }
    clearOutbox(this.db, queued);
    // NOTE: push は META_SERVER_SEQ を進めない。カーソルを進めるのは pull だけ。
    // かつて `Math.max(nextSeq, data.serverSeq)` で進めていたが、pull と push の
    // 間に他端末が書いた変更を取りこぼす原因だったため廃止した。
    // push 直後の自分の変更は次回 pull で LWW 再適用される（冪等）。
    await this.refreshAccount(cookie);
  }

  private applyChanges(changes: SyncChange[]): {
    noteIds: string[];
    settingsChanged: boolean;
    tagsChanged: boolean;
    tagNoteIds: string[];
  } {
    const noteIds: string[] = [];
    let settingsChanged = false;
    let tagsChanged = false;
    const tagNoteIds: string[] = [];
    for (const change of changes) {
      if (change.entity === 'settings' && change.id !== LOCAL_SETTINGS_ID) {
        continue; // このデバイスの設定行 (id='local') のみ適用
      }
      // 新しい Worker が先にデプロイされ、知らないエンティティが返る場合。
      // ここで throw すると nextSeq が進まず同じ change を引き続けてしまうため、skip する。
      if (!isSyncEntity(change.entity)) {
        continue;
      }
      if (!shouldApplyRemoteRow(this.db, change.entity, change.payload)) {
        continue; // ローカルの方が新しい場合は適用しない（LWW）
      }
      applyRemoteRow(this.db, change.entity, change.payload);
      if (change.entity === 'note') noteIds.push(change.id);
      if (change.entity === 'settings') settingsChanged = true;
      if (change.entity === 'tag' || change.entity === 'note_tag') {
        tagsChanged = true;
        if (change.entity === 'note_tag') {
          // note_tag の変更は、関連ノート側のチップ表示の更新にも必要
          tagNoteIds.push((change.payload as SyncNoteTagRow).note_id);
        } else {
          // tag の改名・削除は、そのタグのリンクを持つノート側のチップも更新が必要
          tagNoteIds.push(...listNoteIdsByTag(this.db, change.id));
        }
      }
    }
    return { noteIds, settingsChanged, tagsChanged, tagNoteIds };
  }

  private async refreshAccount(cookie: string): Promise<void> {
    try {
      const res = await fetch(`${AUTH_BASE_URL}/api/auth/get-session`, {
        headers: { cookie, accept: 'application/json' },
      });
      if (res.status === 401) {
        this.onUnauthorized();
        return;
      }
      if (!res.ok) return;
      const body = (await res.json()) as {
        user?: { name?: string; email?: string } | null;
      } | null;
      const user = body?.user;
      if (user) {
        this.setState({
          accountName: user.name ?? null,
          signedInAsEmail: user.email ?? null,
        });
      }
    } catch {
      // アカウント表示の失敗は同期自体には影響させない
    }
  }
}

export function createSyncEngine(db: DatabaseSync): SyncEngine {
  return new SyncEngine(db);
}

export type { SyncEntity, SyncEntityRow, OutboxEntry };
