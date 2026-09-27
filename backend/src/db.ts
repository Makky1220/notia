import { createClient, type Client } from '@libsql/client/web';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';

import { schema } from './db/schema';
import type { Env } from './env';

export type { Client };

/** Turso 接続 1 本分のハンドル。 */
export interface TursoDb {
  /**
   * 生クライアント（HTTP）。drizzle のクエリ API が対応しない操作のために保持する。
   * 現状、Worker 内で使うのは `ensureSchema()` の冪等 DDL だけ
   * （複数ステートメントの逐次実行）。`account-admin.ts` も素の `Client` を引数に取るが、
   * その供給元は CLI スクリプトであって `TursoDb` ではない。
   */
  client: Client;
  /** drizzle ハンドル。スキーマを型に持たせたクエリビルダ。 */
  db: LibSQLDatabase<typeof schema>;
}

/**
 * Workers 公式推奨の `@libsql/client/web`（HTTP）クライアントを drizzle の libsql
 * ドライバに渡す。drizzle が要求するのは `execute` / `batch` だけなので、
 * ネイティブソケットに依存せず workerd 上でそのまま動く。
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
