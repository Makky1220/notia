// 同期エンジンと preload/renderer で共有する型。
// サーバー (backend/src/schema.ts) のトランスポート形状（snake_case）と一致させる。

export type SyncState = 'signed-out' | 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  accountName: string | null;
  signedInAsEmail: string | null;
  lastSyncedAt: number | null;
  error: string | null;
}

export type SyncEntity = 'note' | 'folder' | 'settings';

export interface SyncNoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface SyncFolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface SyncSettingsRow {
  id: string;
  data: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export type SyncEntityRow = SyncNoteRow | SyncFolderRow | SyncSettingsRow;

export interface SyncSendRow {
  entity: SyncEntity;
  row: SyncEntityRow;
}

export interface SyncChange {
  seq: number;
  entity: SyncEntity;
  id: string;
  payload: SyncEntityRow;
}

export interface PushResponse {
  accepted: number;
  rejected: SyncSendRow[];
  serverSeq: number;
}

export interface PullResponse {
  changes: SyncChange[];
  nextSeq: number;
}

/** Better Auth のユーザー（electron ブリッジ経由のスリム版）。 */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  [key: string]: unknown;
}
