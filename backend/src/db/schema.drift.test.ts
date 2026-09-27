import { createClient, type Client } from '@libsql/client';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ensureSchema } from '../schema';
import { schema } from './schema';

/**
 * スキーマ drift 検出テスト。
 *
 * 実 DB のスキーマは `backend/src/schema.ts` の手書き DDL（`ensureSchema()`）が作り、
 * クエリは `backend/src/db/schema.ts` の drizzle 定義に基づく。**この 2 つを二重管理している**ため、
 *  片方だけが更新されると「存在しないカラムを SELECT して 500」「NOT NULL 制約の意図が失われる」
 *  という本番障害につながる。
 *
 * drizzle-kit の生成マイグレーションは採用していない（plan 参照）ので、**このテストが唯一の防護線**。
 * したがって DDL と drizzle 定義のどちらか一方を変更したら、必ずこのテストが red になること。
 */

let client: Client;
let close: () => void;

beforeAll(async () => {
  const c = createClient({ url: ':memory:' });
  client = c as unknown as Client;
  close = () => c.close();
  await ensureSchema(client);
});

afterAll(() => {
  close();
});

interface PragmaColumn {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

/** `PRAGMA table_info(<table>)` を読み 行リストで返す。 */
async function tableInfo(table: string): Promise<PragmaColumn[]> {
  const result = await client.execute(`PRAGMA table_info(${table})`);
  return result.rows as unknown as PragmaColumn[];
}

interface PragmaIndex {
  name: string;
  unique: number;
}

/** `PRAGMA index_list(<table>)` を読み、明示的に宣言したインデックス名を返す。 */
async function indexNames(table: string): Promise<string[]> {
  const result = await client.execute(`PRAGMA index_list(${table})`);
  const rows = result.rows as unknown as PragmaIndex[];
  return (
    rows
      .map((r) => String(r.name))
      // `sqlite_autoindex_*` は UNIQUE 制約から暗黙に作られたもので、
      // drizzle 定義には現れない（`.unique()` はカラム属性であってインデックス宣言ではない）。
      .filter((n) => !n.startsWith('sqlite_autoindex_'))
      .sort()
  );
}

/** drizzle 定義側の主キーカラム名（単一 PK と複合 PK の両方）を返す。 */
function drizzlePrimaryKeys(table: unknown): string[] {
  const config = getTableConfig(table as Parameters<typeof getTableConfig>[0]);
  return [
    ...config.primaryKeys.flatMap((pk) => pk.columns.map((c) => c.name)),
    ...config.columns.filter((c) => c.primary).map((c) => c.name),
  ];
}

describe('drizzle スキーマと手書き DDL の drift', () => {
  for (const [name, table] of Object.entries(schema)) {
    describe(name, () => {
      it('テーブルが存在する', async () => {
        const found = await client.execute(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
          [name],
        );
        expect(
          found.rows.length,
          `テーブル ${name} が DDL で作成されていない`,
        ).toBe(1);
      });

      it('カラム名・型・NOT NULL が一致する', async () => {
        const config = getTableConfig(table);
        const actual = await tableInfo(name);
        const pkNames = new Set(drizzlePrimaryKeys(table));

        // drizzle 側: 宣言順を保持したまま name -> { type, notNull } に畳む
        const expected = new Map(
          config.columns.map((c) => [
            c.name,
            { type: c.getSQLType().toUpperCase(), notNull: c.notNull },
          ]),
        );

        // Compare as sets and name the offending columns explicitly:
        // comparing the sorted arrays directly yields two identical-looking lists on failure.
        const actualCols = actual.map((c) => c.name).sort();
        const expectedCols = [...expected.keys()].sort();
        const missing = expectedCols.filter((c) => !actualCols.includes(c));
        const extra = actualCols.filter((c) => !expectedCols.includes(c));
        expect(
          { missing, extra },
          `${name} のカラム集合が drizzle 定義と一致しない（DDL に無い: ${missing.join(',') || 'なし'} / DDL に余剰: ${extra.join(',') || 'なし'}）`,
        ).toStrictEqual({ missing: [], extra: [] });

        for (const column of actual) {
          const want = expected.get(column.name);
          if (!want) continue;
          expect(
            column.type.toUpperCase(),
            `${name}.${column.name} の型が一致しない`,
          ).toBe(want.type);

          // 主キーカラムは両者を「NOT NULL 相当」に正規化する。
          // DDL は `id TEXT PRIMARY KEY` のように NOT NULL を明示しないが、SQLite の
          // PRAGMA table_info は NOT NULL を 0 と返す（INTEGER PRIMARY KEY ＝ rowid エイリアスも同様）。
          // 一方 drizzle は `.primaryKey()` を常に非 NULL としてモデル化する。この差は
          // 実挙動の差ではないため、比較のたびにこの正規化を挟んで偽陽性を避ける。
          if (pkNames.has(column.name)) continue;
          expect(
            column.notnull === 1,
            `${name}.${column.name} の NOT NULL が一致しない`,
          ).toBe(want.notNull);
        }
      });

      it('主キー（単一・複合とも）が一致する', async () => {
        const actual = await tableInfo(name);

        // PK は `pk` が 1 以上のカラム。複合 PK は 1,2,3… の順に並ぶ。
        const actualPk = actual
          .filter((c) => c.pk > 0)
          .sort((a, b) => a.pk - b.pk)
          .map((c) => c.name);

        expect(
          actualPk,
          `${name} の主キーが drizzle 定義と一致しない`,
        ).toStrictEqual(drizzlePrimaryKeys(table));
      });

      it('UNIQUE 制約が一致する', async () => {
        const config = getTableConfig(table);
        const actualIndexes = await indexNames(name);
        const actualUnique = new Set<string>();

        for (const indexName of actualIndexes) {
          const info = await client.execute(`PRAGMA index_info(${indexName})`);
          const cols = (info.rows as unknown as { name: string }[]).map(
            (r) => r.name,
          );
          actualUnique.add(cols.join(','));
        }

        // drizzle の `.unique()` は uniqueConstraints に出る。
        // ただし `session.token` は DDL 側で `UNIQUE` 制約、drizzle 側も `.unique()` で一致している。
        const expectedUnique = new Set(
          config.uniqueConstraints
            .map((uc) => uc.columns.map((c) => c.name).join(','))
            .filter((s) => s.length > 0),
        );

        // UNIQUE 制約はインデックスとして現れるので、期待集合 ⊆ 実集合であることを確認する
        // （KKT のテーブルごとの index 宣言は別テストで検証する）
        for (const key of expectedUnique) {
          expect(actualUnique.has(key), `${name} に UNIQUE ${key} が無い`).toBe(
            true,
          );
        }
      });
    });
  }

  it('テーブル集合が DDL と一致する（drizzle 側に余剰・欠落が無い）', async () => {
    const result = await client.execute(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
    );
    const actual = (result.rows as unknown as { name: string }[]).map(
      (r) => r.name,
    );
    expect(actual).toStrictEqual(Object.keys(schema).sort());
  });

  it('インデックス宣言が DDL と一致する', async () => {
    // テーブルごとの期待インデックス名（DDL の CREATE INDEX と 1 対 1）
    const expected: Record<string, string[]> = {
      notes: ['idx_notes_user_folder', 'idx_notes_user_updated'],
      folders: ['idx_folders_user_updated'],
      changes: ['idx_changes_user_seq'],
      tags: ['idx_tags_user_updated'],
      note_tags: ['idx_note_tags_user_note', 'idx_note_tags_user_updated'],
    };

    for (const [table, names] of Object.entries(expected)) {
      expect(
        await indexNames(table),
        `${table} のインデックスが一致しない`,
      ).toStrictEqual(names);

      // drizzle 側にも同じインデックスが宣言されていること（逆方向の drift も検出）
      const config = getTableConfig(schema[table as keyof typeof schema]);
      const declared = config.indexes
        .map((i) => i.config.name)
        .filter((n): n is string => n !== undefined)
        .sort();
      expect(
        declared,
        `${table} の drizzle インデックス宣言が一致しない`,
      ).toStrictEqual(names);
    }
  });
});
