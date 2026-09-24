// 管理者用: Turso DB に Email+Password ユーザーを直接作成するスクリプト。
// アプリからのサインアップは disableSignUp で無効化しているため、ログイン用
// アカウントはこのスクリプト（または直接の DB 操作）で作成する。
// パスワードを紛失した場合は scripts/reset-password.ts（pnpm reset-password）で
// 管理者が再発行する。
//
// 使い方:
//   cd backend
//   pnpm create-user <email> [name]              # パスワードは対話入力（非表示）
//   printf '%s\n%s\n' 'pw' 'pw' | pnpm create-user <email>  # パイプ入力
//   USER_PASSWORD=... pnpm create-user <email>   # 自動化・CI 向け（非対話）
// (TURSO_URL / TURSO_AUTH_TOKEN は .dev.vars から読む)
import { createClient } from '@libsql/client';
import { hashPassword } from 'better-auth/crypto';
import { randomUUID } from 'node:crypto';
import process from 'node:process';

import { ensureSchema } from '../src/schema.ts';
import { confirmPassword } from './lib/password-input.ts';

async function run(): Promise<void> {
  const email = process.argv[2];
  if (!email?.includes('@')) {
    console.error(
      'usage: node --env-file=.dev.vars create-user.ts <email> [name]',
    );
    process.exit(1);
  }
  const name = process.argv[3] ?? email.split('@')[0] ?? email;

  const url = process.env['TURSO_URL'];
  const authToken = process.env['TURSO_AUTH_TOKEN'];
  if (!url || !authToken) {
    console.error(
      'TURSO_URL / TURSO_AUTH_TOKEN が .dev.vars に設定されていません',
    );
    process.exit(1);
  }

  const client = createClient({ url, authToken });
  try {
    // 初回のみ: Worker と同じ冪等 DDL でスキーマを作成する（Worker 未起動でも安全）
    await ensureSchema(client);
    const existing = await client.execute({
      sql: 'SELECT id FROM "user" WHERE email = ?',
      args: [email],
    });
    if (existing.rows.length > 0) {
      console.error(`既に登録済みのメールアドレスです: ${email}`);
      process.exit(1);
    }

    const password = await confirmPassword();
    const hash = await hashPassword(password);

    // better-auth の credential アカウント形式に合わせて user + account を作成する
    // （providerId='credential', accountId=userId）。
    const now = Date.now();
    const userId = randomUUID();
    await client.batch(
      [
        {
          sql: `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
                VALUES (?, ?, ?, 1, NULL, ?, ?)`,
          args: [userId, name, email, now, now],
        },
        {
          sql: `INSERT INTO account (id, userId, accountId, providerId, password, createdAt, updatedAt)
                VALUES (?, ?, ?, 'credential', ?, ?, ?)`,
          args: [randomUUID(), userId, userId, hash, now, now],
        },
      ],
      'write',
    );
    console.log(`ユーザーを作成しました: ${email} (name=${name})`);
  } finally {
    client.close();
  }
}

run().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'ユーザー作成に失敗しました',
  );
  process.exit(1);
});
