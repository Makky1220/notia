import type { Client } from '@libsql/client/web';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { hashPassword } from 'better-auth/crypto';

import { schema, user } from './db/schema';

/**
 * 管理者用: 既存ユーザーのパスワードを再発行する（パスワード紛失時の運用フロー）。
 * - 対象メールのユーザーがいなければ false を返す（呼び出し側でエラー表示）
 * - credential アカウントの password hash を更新し、既存セッションを全て失効させる
 * - アプリの v1 にパスワードリセット UI はないため、CLI（scripts/reset-password.ts）から使う
 *
 * **注意: 下の `client.batch` は意図的に生 SQL のまま残す。**
 * 「password hash の更新」と「全セッション削除」は 1 トランザクションで一括されないと、
 * 前者だけ成功してセッションが残ると、再発行したパスワードが古いセッションに奪われる。
 * drizzle の逐次クエリへ機械的に置換するとこの atomicity を黙って失うため、
 * `client.batch(..., 'write')` を使う（batch は単一トランザクションで実行される）。
 */
export async function resetPasswordForUser(
  client: Client,
  email: string,
  newPassword: string,
): Promise<boolean> {
  const db = drizzle(client, { schema });
  const found = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .limit(1);
  const target = found[0];
  if (!target) return false;

  const hash = await hashPassword(newPassword);
  await client.batch(
    [
      {
        sql: `UPDATE account SET password = ? WHERE userId = ? AND providerId = 'credential'`,
        args: [hash, target.id],
      },
      { sql: 'DELETE FROM session WHERE userId = ?', args: [target.id] },
    ],
    'write',
  );
  return true;
}
