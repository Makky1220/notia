import type { DatabaseSync } from 'node:sqlite';

import type {
  SyncEntity,
  SyncEntityRow,
  SyncFolderRow,
  SyncNoteRow,
  SyncNoteTagRow,
  SyncSettingsRow,
  SyncTagRow,
} from '@note-app/sync-contract';

/** ローカル設定の同期行 ID（サーバー側は user_id ごとに 1 行持つ）。 */
export const LOCAL_SETTINGS_ID = 'local';

export interface OutboxEntry {
  entity: SyncEntity;
  entity_id: string;
}

export function getSyncMeta(db: DatabaseSync, key: string): string | null {
  const row = db
    .prepare('SELECT value FROM sync_meta WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setSyncMeta(
  db: DatabaseSync,
  key: string,
  value: string,
): void {
  db.prepare(
    `INSERT INTO sync_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}

export function listOutbox(db: DatabaseSync): OutboxEntry[] {
  return db
    .prepare('SELECT entity, entity_id FROM outbox ORDER BY created_at ASC')
    .all() as unknown as OutboxEntry[];
}

export function clearOutbox(db: DatabaseSync, entries: OutboxEntry[]): void {
  const statement = db.prepare(
    'DELETE FROM outbox WHERE entity = ? AND entity_id = ?',
  );
  for (const { entity, entity_id } of entries) {
    statement.run(entity, entity_id);
  }
}

/**
 * そのタグがリンクしているノート id を返す。タグの改名・削除を pull した
 * とき、関連ノート側のチップ表示を更新するために使う。リンクが tombstone
 * 済みでもノート id は返す（チップからもタグが消えるべきであるため）。
 */
export function listNoteIdsByTag(db: DatabaseSync, tagId: string): string[] {
  const rows = db
    .prepare('SELECT note_id FROM note_tags WHERE tag_id = ?')
    .all(tagId) as unknown as { note_id: string }[];
  return rows.map((row) => row.note_id);
}

/**
 * 未知 entity の到達点。server からの JSON は型付けされないため、未知値を
 * 黙って settings 等へ落とさず明示的に落とす（データ損失防止）。
 * `never` 引数により、SyncEntity に entity を追加し忘れると TS エラーになる。
 */
function unknownEntity(entity: never): never {
  throw new Error(`unknown sync entity: ${String(entity)}`);
}

/** outbox エントリの現在スナップショット（snake_case）。 */
export function rowSnapshot(
  db: DatabaseSync,
  entity: SyncEntity,
  id: string,
): SyncEntityRow | null {
  if (entity === 'note') {
    const row = db
      .prepare(
        `SELECT id, folder_id, title, content, created_at, updated_at,
                deleted_at, purged_at
         FROM notes WHERE id = ?`,
      )
      .get(id) as SyncNoteRow | undefined;
    return row ?? null;
  }
  if (entity === 'folder') {
    const row = db
      .prepare(
        `SELECT id, name, parent_id, created_at, updated_at, deleted_at
         FROM folders WHERE id = ?`,
      )
      .get(id) as SyncFolderRow | undefined;
    return row ?? null;
  }
  if (entity === 'tag') {
    const row = db
      .prepare(
        `SELECT id, name, created_at, updated_at, deleted_at
         FROM tags WHERE id = ?`,
      )
      .get(id) as SyncTagRow | undefined;
    return row ?? null;
  }
  if (entity === 'note_tag') {
    const row = db
      .prepare(
        `SELECT id, note_id, tag_id, created_at, updated_at, deleted_at, purged_at
         FROM note_tags WHERE id = ?`,
      )
      .get(id) as SyncNoteTagRow | undefined;
    return row ?? null;
  }
  if (entity === 'settings') {
    const row = db
      .prepare('SELECT data, updated_at FROM settings WHERE user_id = ?')
      .get(LOCAL_SETTINGS_ID) as
      | { data: string; updated_at: number }
      | undefined;
    if (!row) return null;
    return {
      id: LOCAL_SETTINGS_ID,
      data: row.data,
      created_at: row.updated_at,
      updated_at: row.updated_at,
      deleted_at: null,
    };
  }
  return unknownEntity(entity);
}

function localUpdatedAt(
  db: DatabaseSync,
  entity: SyncEntity,
  id: string,
): number | undefined {
  if (entity === 'note') {
    const row = db
      .prepare('SELECT updated_at FROM notes WHERE id = ?')
      .get(id) as { updated_at: number } | undefined;
    return row?.updated_at;
  }
  if (entity === 'folder') {
    const row = db
      .prepare('SELECT updated_at FROM folders WHERE id = ?')
      .get(id) as { updated_at: number } | undefined;
    return row?.updated_at;
  }
  if (entity === 'tag') {
    const row = db
      .prepare('SELECT updated_at FROM tags WHERE id = ?')
      .get(id) as { updated_at: number } | undefined;
    return row?.updated_at;
  }
  if (entity === 'note_tag') {
    const row = db
      .prepare('SELECT updated_at FROM note_tags WHERE id = ?')
      .get(id) as { updated_at: number } | undefined;
    return row?.updated_at;
  }
  if (entity === 'settings') {
    const row = db
      .prepare('SELECT updated_at FROM settings WHERE user_id = ?')
      .get(LOCAL_SETTINGS_ID) as { updated_at: number } | undefined;
    return row?.updated_at;
  }
  return unknownEntity(entity);
}

/**
 * pull 適用の LWW ガード。ローカル行が存在しない（初回）なら常に適用、
 * 既存行がある場合は「サーバー版が新しい」ときだけ上書きする。
 * （サーバー push 側と対称の updated_at 比較で収束を保証）
 */
export function shouldApplyRemoteRow(
  db: DatabaseSync,
  entity: SyncEntity,
  row: SyncEntityRow,
): boolean {
  const local = localUpdatedAt(db, entity, row.id);
  if (local === undefined) return true;
  return row.updated_at >= local;
}

/**
 * リモート行のローカル適用。直接 SQL のみ（outbox には入れない）。
 * 削除行 (deleted_at あり) も同じく upsert して保持し、クエリ側で隠す。
 * `purged_at` が立っている行（または紐づく note が purged の note_tags）は
 * 物理削除する — 復元不能に消えたことを全端末へ伝搬する。
 */
export function applyRemoteRow(
  db: DatabaseSync,
  entity: SyncEntity,
  row: SyncEntityRow,
): void {
  if (entity === 'note') {
    const r = row as SyncNoteRow;
    if (r.purged_at != null) {
      db.prepare(`DELETE FROM notes WHERE id = ?`).run(r.id);
      db.prepare(`DELETE FROM note_tags WHERE note_id = ?`).run(r.id);
      return;
    }
    db.prepare(
      `INSERT INTO notes
         (id, folder_id, title, content, created_at, updated_at, deleted_at, purged_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         folder_id = excluded.folder_id,
         title = excluded.title,
         content = excluded.content,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at,
         purged_at = excluded.purged_at`,
    ).run(
      r.id,
      r.folder_id,
      r.title,
      r.content,
      r.created_at,
      r.updated_at,
      r.deleted_at,
      r.purged_at ?? null,
    );
    return;
  }
  if (entity === 'folder') {
    const r = row as SyncFolderRow;
    db.prepare(
      `INSERT INTO folders
         (id, name, parent_id, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         parent_id = excluded.parent_id,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at`,
    ).run(r.id, r.name, r.parent_id, r.created_at, r.updated_at, r.deleted_at);
    return;
  }
  if (entity === 'tag') {
    const r = row as SyncTagRow;
    db.prepare(
      `INSERT INTO tags (id, name, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at`,
    ).run(r.id, r.name, r.created_at, r.updated_at, r.deleted_at);
    return;
  }
  if (entity === 'note_tag') {
    const r = row as SyncNoteTagRow;
    if (r.purged_at != null) {
      db.prepare(`DELETE FROM note_tags WHERE id = ?`).run(r.id);
      return;
    }
    db.prepare(
      `INSERT INTO note_tags
         (id, note_id, tag_id, created_at, updated_at, deleted_at, purged_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         note_id = excluded.note_id,
         tag_id = excluded.tag_id,
         created_at = excluded.created_at,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at,
         purged_at = excluded.purged_at`,
    ).run(
      r.id,
      r.note_id,
      r.tag_id,
      r.created_at,
      r.updated_at,
      r.deleted_at,
      r.purged_at ?? null,
    );
    return;
  }
  if (entity === 'settings') {
    const r = row as SyncSettingsRow;
    if (r.deleted_at != null) {
      db.prepare('DELETE FROM settings WHERE user_id = ?').run(
        LOCAL_SETTINGS_ID,
      );
    } else {
      db.prepare(
        `INSERT INTO settings (user_id, data, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           data = excluded.data, updated_at = excluded.updated_at`,
      ).run(LOCAL_SETTINGS_ID, r.data, r.updated_at);
    }
    return;
  }
  return unknownEntity(entity);
}

export function localSettingsPayload(
  db: DatabaseSync,
): Record<string, unknown> {
  const row = db
    .prepare('SELECT data FROM settings WHERE user_id = ?')
    .get(LOCAL_SETTINGS_ID) as { data: string } | undefined;
  if (!row) return {};
  try {
    return JSON.parse(row.data) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * 孤児 note_tags の掃除。紐づく note が存在しない、または purged 済みの
 * 行を削除する。同期適用後 or 一定間隔で呼ぶ軽量スイープ。
 * 処理した行数を返す。
 */
export function sweepOrphanNoteTags(db: DatabaseSync): number {
  const result = db
    .prepare(
      `DELETE FROM note_tags
       WHERE note_id NOT IN (SELECT id FROM notes WHERE purged_at IS NULL)`,
    )
    .run();
  return Number(result.changes);
}
