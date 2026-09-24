import { betterAuth } from 'better-auth';
import { electron } from '@better-auth/electron';
import type { Kysely } from 'kysely';

import type { Env } from './env';
import type { Database } from './schema';

/**
 * Better Auth サーバー設定。
 * - Email+Password のみ（OAuth なし）。新規登録は無効化し、アカウントは管理者が
 *   `npm run create-user`（backend/scripts/create-user.ts）で直接作成する。
 *   パスワード紛失時は `pnpm reset-password`（scripts/reset-password.ts）で再発行する
 *   （アプリ側のリセット UI は v1 対象外）
 * - electron プラグインは Electron main からのリクエスト（origin: com.note-app.app:/）の
 *   セッションクッキー永続化に使用する
 * - 同期メタデータは Turso (Kysely + kysely-libsql) に保存
 */
export function createAuth(env: Env, db: Kysely<Database>) {
  return betterAuth({
    baseURL: env.BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    // Kysely インスタンスは素で渡すとアダプタが認識できない（kysely: null →
    // "Failed to initialize database adapter"）。{ db, type } 形式でラップする必要がある
    // （better-auth 公式の Kysely アダプタ仕様。Turso は LibsqlDialect = SQLite 互換）。
    database: { db, type: 'sqlite' },
    trustedOrigins: ['com.note-app.app:/'],
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    plugins: [electron()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
