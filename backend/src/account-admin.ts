import type { Client } from '@libsql/client/web';
import { hashPassword } from 'better-auth/crypto';

/**
 * 管理者用: 既存ユーザーのパスワードを再発行する（パスワード紛失時の運用フロー）。
 * - 対象メールのユーザーがいなければ false を返す（呼び出し側でエラー表示）
 * - credential アカウントの password hash を更新し、既存セッションを全て失効させる
 * - アプリの v1 にパスワードリセット UI はないため、CLI（scripts/reset-password.ts）から使う
 */
export async function resetPasswordForUser(
  client: Client,
  email: string,
  newPassword: string,
): Promise<boolean> {
  const found = await client.execute({
    sql: 'SELECT id FROM "user" WHERE email = ?',
    args: [email],
  });
  const user = found.rows[0] as { id: string } | undefined;
  if (!user) return false;

  const hash = await hashPassword(newPassword);
  await client.batch(
    [
      {
        sql: `UPDATE account SET password = ? WHERE userId = ? AND providerId = 'credential'`,
        args: [hash, user.id],
      },
      { sql: 'DELETE FROM session WHERE userId = ?', args: [user.id] },
    ],
    'write',
  );
  return true;
}
