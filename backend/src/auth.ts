import { betterAuth } from 'better-auth';
import { electron } from '@better-auth/electron';
import type { Kysely } from 'kysely';

import type { Env } from './env';
import type { Database } from './schema';

/**
 * Better Auth サーバー設定。
 * - Email+Password は無効（OAuth のみ）
 * - electron プラグインでディープリンク復帰 (com.note-app.app://) を有効化
 * - 同期メタデータは Turso (Kysely + kysely-libsql) に保存
 */
export function createAuth(env: Env, db: Kysely<Database>) {
  return betterAuth({
    baseURL: env.BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    // Turso は better-auth 公式の Kysely 経由で接続 (LibsqlDialect)
    database: db,
    trustedOrigins: ['com.note-app.app:/'],
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
      github: {
        clientId: env.GITHUB_CLIENT_ID,
        clientSecret: env.GITHUB_CLIENT_SECRET,
      },
    },
    plugins: [electron()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
