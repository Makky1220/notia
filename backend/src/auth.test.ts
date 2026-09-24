import { createClient } from '@libsql/client';
import { hashPassword } from 'better-auth/crypto';
import { Kysely } from 'kysely';
import { LibsqlDialect } from '@libsql/kysely-libsql';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { createAuth } from './auth';
import { resetPasswordForUser } from './account-admin';
import type { Env } from './env';
import { ensureSchema } from './schema';

const env: Env = {
  TURSO_URL: ':memory:',
  TURSO_AUTH_TOKEN: 'test',
  BETTER_AUTH_SECRET: '0123456789abcdef0123456789abcdef',
  BASE_URL: 'http://localhost:8787',
};

/**
 * 回帰テスト: better-auth に Kysely を渡す際は素のインスタンスではなく
 * { db, type } でラップする必要がある。素の Kysely は createKyselyAdapter が
 * kysely: null を返すため「Failed to initialize database adapter」で API 呼び出しが
 * 失敗する（PR #13 導入直後に発生した障害）。
 * Worker と同じ手順（ensureSchema → createAuth）で、実 SQL 上で signInEmail が
 * 成立することを検証する。
 */
describe('auth database adapter shape', () => {
  it('signInEmail が user 作成済みの in-memory libsql 上で成功する', async () => {
    const client = createClient({ url: ':memory:' });
    const db = new Kysely<{
      user: Record<string, unknown>;
      account: Record<string, unknown>;
    }>({
      dialect: new LibsqlDialect({ client: client as never }),
    });

    await ensureSchema(client as never);

    const auth = createAuth(env, db as never);

    const email = 'user@example.com';
    const now = Date.now();
    const userId = randomUUID();
    const hash = await hashPassword('password123');
    await client.batch(
      [
        {
          sql: `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
                VALUES (?, ?, ?, 1, NULL, ?, ?)`,
          args: [userId, email, email, now, now],
        },
        {
          sql: `INSERT INTO account (id, userId, accountId, providerId, password, createdAt, updatedAt)
                VALUES (?, ?, ?, 'credential', ?, ?, ?)`,
          args: [randomUUID(), userId, userId, hash, now, now],
        },
      ],
      'write',
    );

    const res = await auth.api.signInEmail({
      body: { email, password: 'password123' },
    });

    // アダプタ初期化 + credential 検証 + セッション作成が DB 上で実現している
    expect(res).toHaveProperty('user');
    expect(res.user?.email).toBe(email);
    expect(res).toHaveProperty('token');
    client.close();
  });

  it('resetPasswordForUser で再発行したパスワードでサインインできる（旧パスワード・未登録メールは失敗）', async () => {
    const client = createClient({ url: ':memory:' });
    const db = new Kysely<{
      user: Record<string, unknown>;
      account: Record<string, unknown>;
    }>({
      dialect: new LibsqlDialect({ client: client as never }),
    });

    await ensureSchema(client as never);
    const auth = createAuth(env, db as never);

    const email = 'reset@example.com';
    const now = Date.now();
    const userId = randomUUID();
    const oldHash = await hashPassword('old-password-123');
    await client.batch(
      [
        {
          sql: `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
                VALUES (?, ?, ?, 1, NULL, ?, ?)`,
          args: [userId, email, email, now, now],
        },
        {
          sql: `INSERT INTO account (id, userId, accountId, providerId, password, createdAt, updatedAt)
                VALUES (?, ?, ?, 'credential', ?, ?, ?)`,
          args: [randomUUID(), userId, userId, oldHash, now, now],
        },
      ],
      'write',
    );

    // 旧パスワードではサインインできる
    const before = await auth.api.signInEmail({
      body: { email, password: 'old-password-123' },
    });
    expect(before).toHaveProperty('token');

    // 管理者による再発行（パスワード hash 更新 + セッション失効）
    const updated = await resetPasswordForUser(
      client as never,
      email,
      'new-password-456',
    );
    expect(updated).toBe(true);

    // 新パスワードでサインインできる
    const after = await auth.api.signInEmail({
      body: { email, password: 'new-password-456' },
    });
    expect(after).toHaveProperty('token');
    expect(after.user?.email).toBe(email);

    // 旧パスワードは 401 で失敗する（better-auth の APIError.status は "UNAUTHORIZED"）
    let status: string | undefined;
    try {
      await auth.api.signInEmail({
        body: { email, password: 'old-password-123' },
      });
    } catch (error) {
      status = (error as { status?: string }).status;
    }
    expect(status).toBe('UNAUTHORIZED');

    // 未登録メールは false（何も更新しない）
    expect(
      await resetPasswordForUser(
        client as never,
        'nobody@example.com',
        'new-password-789',
      ),
    ).toBe(false);
    client.close();
  });
});
