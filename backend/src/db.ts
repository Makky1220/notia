import { createClient, type Client, type InValue } from '@libsql/client/web';
import { Kysely } from 'kysely';
import { LibsqlDialect } from '@libsql/kysely-libsql';

import type { Env } from './env';
import type { Database } from './schema';

export type { Client, InValue };

export interface ExecuteResult {
  rows: Record<string, unknown>[];
  rowsAffected: number;
  lastInsertRowid: number | bigint | null | undefined;
}

export interface TursoDb {
  /** 生 SQL 実行用クライアント（@libsql/client/web = HTTP）。 */
  client: Client;
  /** better-auth 用 Kysely インスタンス（同一クライアントを共有）。 */
  kysely: Kysely<Database>;
  /** パラメータ化 SQL の読み書きヘルパ。 */
  run(sql: string, args?: InValue[]): Promise<ExecuteResult>;
}

/**
 * M0 スパイク決定: kysely-libsql の LibsqlDialect は
 * execute({sql,args}) / transaction() / close() しか要求しないため、
 * Workers 公式推奨の @libsql/client/web (HTTP) を外挿して動かす。
 */
export function createDb(
  env: Pick<Env, 'TURSO_URL' | 'TURSO_AUTH_TOKEN'>,
): TursoDb {
  const client = createClient({
    url: env.TURSO_URL,
    authToken: env.TURSO_AUTH_TOKEN,
  });

  const kysely = new Kysely<Database>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- web client 型は main クライアント型と構造互換
    dialect: new LibsqlDialect({ client: client as any }),
  });

  return {
    client,
    kysely,
    async run(sql: string, args: InValue[] = []) {
      const result = await client.execute({ sql, args });
      return {
        rows: result.rows as Record<string, unknown>[],
        rowsAffected: result.rowsAffected,
        lastInsertRowid: result.lastInsertRowid,
      };
    },
  };
}
