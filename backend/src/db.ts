import { createClient, type Client, type InValue } from '@libsql/client/web';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';

import { schema } from './db/schema';
import type { Env } from './env';

export type { Client, InValue };

/** Turso 接続 1 本分のハンドル。 */
export interface TursoDb {
  /**
   * 生クライアント（HTTP）。`ensureSchema()` と `account-admin.ts` の
   * stored procedure 呼び出し（`client.batch(..., 'write')`）のために保持する。
   * 通常のクエリは `db` を使う。
   */
  client: Client;
  /** drizzle ハンドル。スキーマを型に持たせたクエリビルダ。 */
  db: LibSQLDatabase<typeof schema>;
}

/**
 * Workers 公式推奨の `@libsql/client/web`（HTTP）客户端を drizzle の libsql
 * ドライバに渡す。drizzle は `client.execute` / `client.batch` しか要求しないため
 * ネイティブソケットに依存せず、workerd 上でそのまま動く。
 *
 * `client` も同時に保持するのは、次の 2 つが drizzle のクエリ API に対応していないため:
 * - `ensureSchema()` の冪等 DDL（複数ステートメントの逐次実行）
 * - `account-admin.ts` の stored procedure（トランザクション原子性が必須）
 */
export function createDb(
  env: Pick<Env, 'TURSO_URL' | 'TURSO_AUTH_TOKEN'>,
): TursoDb {
  const client = createClient({
    url: env.TURSO_URL,
    authToken: env.TURSO_AUTH_TOKEN,
  });

  return { client, db: drizzle(client, { schema }) };
}
