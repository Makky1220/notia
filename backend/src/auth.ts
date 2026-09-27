import { betterAuth } from 'better-auth';
import { electron } from '@better-auth/electron';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { LibSQLDatabase } from 'drizzle-orm/libsql';

import { schema } from './db/schema';
import type { Env } from './env';

/**
 * Better Auth サーバー設定。
 * - Email+Password のみ（OAuth なし）。新規登録は無効化し、アカウントは管理者が
 *   `npm run create-user`（backend/scripts/create-user.ts）で直接作成する。
 *   パスワード紛失時は `pnpm reset-password`（scripts/reset-password.ts）で再発行する
 *   （アプリ側のリセット UI は v1 対象外）
 * - electron プラグインは Electron main からのリクエスト（origin: com.note-app.app:/）の
 *   セッションクッキー永続化に使用する
 * - 認証・同期メタデータは Turso（drizzle-orm + @libsql/client/web）に保存
 *
 * `camelCase: true` は必須。better-auth が `emailVerified` / `createdAt` / `userId` を
 * そのまま列名で参照するためで、これがないと drizzle のプロパティ名
 * （snake_case の同期テーブルを含む）と列名がずれる。
 * 逆にこの設定なら**既存の Turso スキーマを 1 カラムも変えずにそのまま再利用できる**。
 */
export function createAuth(env: Env, db: LibSQLDatabase<typeof schema>) {
  return betterAuth({
    baseURL: env.BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
      camelCase: true,
    }),
    trustedOrigins: ['com.note-app.app:/'],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    plugins: [electron()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
