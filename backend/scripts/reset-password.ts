// 管理者用: 既存ユーザーのパスワードを再発行するスクリプト。
// アプリの v1 にパスワードリセット / 確認メールはないため、パスワード紛失時は
// このスクリプトで管理者が再設定する（既存セッションも同時に失効する）。
//
// 使い方:
//   cd backend
//   pnpm reset-password <email>                       # 新パスワードは対話入力（非表示）
//   printf '%s\n%s\n' 'pw' 'pw' | pnpm reset-password <email>  # パイプ入力
//   USER_PASSWORD=... pnpm reset-password <email>     # 自動化・CI 向け（非対話）
// (TURSO_URL / TURSO_AUTH_TOKEN は .dev.vars から読む)
import { createClient } from '@libsql/client';
import process from 'node:process';

import { resetPasswordForUser } from '../src/account-admin.ts';
import { ensureSchema } from '../src/schema.ts';
import { confirmPassword } from './lib/password-input.ts';

async function run(): Promise<void> {
  const email = process.argv[2];
  if (!email?.includes('@')) {
    console.error('usage: node --env-file=.dev.vars reset-password.ts <email>');
    process.exit(1);
  }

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
    // Worker と同じ冪等 DDL（スキーマ未作成でも安全）
    await ensureSchema(client);
    const newPassword = await confirmPassword();
    const updated = await resetPasswordForUser(client, email, newPassword);
    if (!updated) {
      console.error(`ユーザーが見つかりません: ${email}`);
      process.exit(1);
    }
    console.log(`パスワードを再設定しました: ${email}`);
  } finally {
    client.close();
  }
}

run().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'パスワードの再設定に失敗しました',
  );
  process.exit(1);
});
