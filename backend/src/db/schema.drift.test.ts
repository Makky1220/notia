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
  /** `c` = CREATE INDEX, `u` = UNIQUE 制約, `pk` = 主キー。 */
  origin: string;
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

/**
 * `PRAGMA index_list` から UNIQUE 制約を読み、制約ごとのカラム集合（`,` 連結）を返す。
 *
 * `indexNames()` と違い `sqlite_autoindex_*` を除外しない。SQLite はカラム単位の
 * `UNIQUE` を auto-index としてしか露出しないため、除外すると UNIQUE 検査が空振りする
 * （`expectedUnique` が空集合になり、アサーションが 1 つも走らない）。
 * 主キー由来の auto-index（`origin = 'pk'`）だけは UNIQUE 制約ではないので除く。
 */
async function uniqueColumnSets(table: string): Promise<string[]> {
  const result = await client.execute(`PRAGMA index_list(${table})`);
  const rows = result.rows as unknown as PragmaIndex[];
  const sets: string[] = [];
  for (const row of rows) {
    if (Number(row.unique) !== 1 || row.origin === 'pk') continue;
    const info = await client.execute(`PRAGMA index_info(${row.name})`);
    const cols = (info.rows as unknown as { name: string }[]).map(
      (r) => r.name,
    );
    if (cols.length > 0) sets.push(cols.join(','));
  }
  return sets.sort();
}

/**
 * drizzle 定義側の UNIQUE 制約をカラム集合の配列で返す。
 *
 * drizzle 0.45.3 では 2 つの出所がある:
 * - テーブル単位の `unique()` は `config.uniqueConstraints` に出る
 * - カラム単位の `.unique()`（本スキーマの認証 4 表が使う形）は **`uniqueConstraints` に出ない**。
 *   `config.columns[].isUnique` を見る必要がある。実験で確認済み。
 */
function drizzleUniqueColumnSets(table: unknown): string[] {
  const config = getTableConfig(table as Parameters<typeof getTableConfig>[0]);
  return [
    ...config.uniqueConstraints.map((uc) =>
      uc.columns.map((c) => c.name).join(','),
    ),
    ...config.columns.filter((c) => c.isUnique).map((c) => c.name),
  ]
    .filter((name) => name.length > 0)
    .sort();
}

/** 式を囲む外側のパーレンを取り除く（`(unixepoch() * 1000)` -> `unixepoch() * 1000`）。 */
function stripOuterParens(value: string): string {
  let out = value.trim();
  while (out.startsWith('(') && out.endsWith(')'))
    out = out.slice(1, -1).trim();
  return out;
}

/**
 * `PRAGMA table_info` の `dflt_value` を drizzle 側の表記へ揃える。
 * SQLite は文字列既定値をシングルクォートで囲む（`''` / `'{}'`）ので外す。
 */
function normalizeDfltValue(value: string | null): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return stripOuterParens(trimmed);
}

/**
 * drizzle 側の既定値を SQL 文字列へ落とす。未指定は null。
 * `sql\`...\`` はクエリチャンクに分解されているので中身を取り出して parens を外す。
 */
function drizzleDefaultToSql(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  const chunks = (value as { queryChunks?: { value?: unknown }[] }).queryChunks;
  if (!Array.isArray(chunks)) return null;
  let out = '';
  for (const chunk of chunks) {
    if (typeof chunk.value === 'string') out += chunk.value;
    else if (Array.isArray(chunk.value)) {
      for (const v of chunk.value) if (typeof v === 'string') out += v;
    }
  }
  return out.length > 0 ? stripOuterParens(out) : null;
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
        // 両方向の集合一致で比較する。「drizzle 側 ⊆ DDL 側」だけだと
        // DDL だけに残った 余分な UNIQUE（あるいは drizzle 側の検査が空振りした状態）を
        // 検出できない。実際、カラム単位の `.unique()` は `uniqueConstraints` に出ないため
        // 旧実装は 10 テーブルすべてでアサーションが 0 回という空振りになっていた。
        expect(
          await uniqueColumnSets(name),
          `${name} の UNIQUE 制約が drizzle 定義と一致しない`,
        ).toStrictEqual(drizzleUniqueColumnSets(table));
      });

      it('既定値（DEFAULT）が一致する', async () => {
        // `changes.created_at` は push 経路が値を渡さず DDL の既定値に依存している。
        // ここを検査しないと DEFAULT を 1 文字変えただけで全 sync 書き込みが 500 になり、
        // どのテストも red にならない。
        const config = getTableConfig(table);
        const actual = await tableInfo(name);
        const byName = new Map(config.columns.map((c) => [c.name, c]));

        const names = new Set([
          ...actual.map((c) => c.name),
          ...config.columns.map((c) => c.name),
        ]);

        const diffs: string[] = [];
        for (const columnName of names) {
          const pragma = actual.find((c) => c.name === columnName);
          const declared = byName.get(columnName);
          const got = pragma ? normalizeDfltValue(pragma.dflt_value) : null;
          const want = declared ? drizzleDefaultToSql(declared.default) : null;
          if (got !== want) {
            diffs.push(
              `${columnName}: DDL=${got ?? '(なし)'} / drizzle=${want ?? '(なし)'}`,
            );
          }
        }
        expect(
          diffs,
          `${name} の DEFAULT が一致しない:\n${diffs.join('\n')}`,
        ).toStrictEqual([]);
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
