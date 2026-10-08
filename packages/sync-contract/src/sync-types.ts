// 同期エンジンと preload/renderer / backend で共有する型。
// サーバー (apps/backend) のトランスポート形状（snake_case）と一致させる。

export type SyncState = 'signed-out' | 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  accountName: string | null;
  signedInAsEmail: string | null;
  lastSyncedAt: number | null;
  error: string | null;
}

/**
 * 同期エンティティの一覧。`SyncEntity` はこの配列から派生させるので、
 * サーバーが新しいエンティティを返すようになった場合の runtime 判定にも使える。
 */
export const SYNC_ENTITIES = [
  'note',
  'folder',
  'settings',
  'tag',
  'note_tag',
] as const;

export type SyncEntity = (typeof SYNC_ENTITIES)[number];

/**
 * ネットワーク由来の値が既知のエンティティかを判定する。
 * 新しい Worker が先にデプロイされ、古いクライアントが未知のエンティティを
 * pull しても throw して同期が停止しないようにするためのガード。
 */
export function isSyncEntity(value: unknown): value is SyncEntity {
  return (
    typeof value === 'string' &&
    (SYNC_ENTITIES as readonly string[]).includes(value)
  );
}

export interface SyncNoteRow {
  id: string;
  folder_id: string | null;
  title: string;
  content: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  /** 完全削除（purge）時刻。設定されると全ての端末・サーバーから「消えた」扱いになる。 */
  purged_at?: number | null;
}

export interface SyncTagRow {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  /** 完全削除（purge）時刻。 */
  purged_at?: number | null;
}

/** `id` は `${noteId}:${tagId}` の client 生成複合 id。 */
export interface SyncNoteTagRow {
  id: string;
  note_id: string;
  tag_id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  /** 完全削除（purge）時刻。 */
  purged_at?: number | null;
}

export interface SyncFolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  /** 完全削除（purge）時刻。 */
  purged_at?: number | null;
}

export interface SyncSettingsRow {
  id: string;
  data: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  /** 完全削除（purge）時刻。 */
  purged_at?: number | null;
}

export type SyncEntityRow =
  | SyncNoteRow
  | SyncFolderRow
  | SyncSettingsRow
  | SyncTagRow
  | SyncNoteTagRow;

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
