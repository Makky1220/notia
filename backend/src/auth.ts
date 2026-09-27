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
 * better-auth の Drizzle アダプタは `table[betterAuth のフィールド名]` で参照するため、
 * **drizzle のプロパティ名がそのままである必要がある**。`backend/src/db/schema.ts`
 * で認証 4 表を camelCase のまま宣言している理由はこれ。
 * その結果、既存の Turso スキーマ（`emailVerified` / `createdAt` / `userId` の列名）を
 * 1 カラムも変えずに再利用できる。実測: プロパティ名を snake_case にすると
 * `BetterAuthError: Drizzle schema mismatch` で失敗する。
 *
 * なお `camelCase` オプションは**実行時には参照されない**（`@better-auth/drizzle-adapter` の
 * ランタイムバンドルに 0 件。`npx @better-auth/cli generate` のスキーマ生成時だけ効く）。
 * ここでは手書きスキーマを使うので実質 no-op であり、意図が分かるように残しているだけ。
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
