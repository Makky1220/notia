import { betterAuth } from 'better-auth';
import { electron } from '@better-auth/electron';
import type { Kysely } from 'kysely';

import type { Env } from './env';
import type { Database } from './schema';

/**
 * Better Auth サーバー設定。
 * - Email+Password のみ（OAuth なし）。新規登録は無効化し、アカウントは管理者が
 *   `npm run create-user`（backend/scripts/create-user.ts）で直接作成する
 * - electron プラグインは Electron main からのリクエスト（origin: com.note-app.app:/）の
 *   セッションクッキー永続化に使用する
 * - 同期メタデータは Turso (Kysely + kysely-libsql) に保存
 */
export function createAuth(env: Env, db: Kysely<Database>) {
  return betterAuth({
    baseURL: env.BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    // Turso は better-auth 公式の Kysely 経由で接続 (LibsqlDialect)
    database: db,
    trustedOrigins: ['com.note-app.app:/'],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    plugins: [electron()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
