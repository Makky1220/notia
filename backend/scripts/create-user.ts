// 管理者用: Turso DB に Email+Password ユーザーを直接作成するスクリプト。
// アプリからのサインアップは disableSignUp で無効化しているため、ログイン用
// アカウントはこのスクリプト（または直接の DB 操作）で作成する。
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
import { createInterface, type Interface } from 'node:readline';
import { Writable } from 'node:stream';
import { ensureSchema } from '../src/schema.ts';

const SCRIPT_NAME = 'create-user';

/** readline の入力をマスクするための出力ストリーム（muted 中は出力を抑止する）。 */
function createMaskedOutput(): Writable & { muted: boolean } {
  const output = new Writable({
    write(
      this: Writable,
      chunk: Buffer | string,
      _e: string,
      cb: () => void,
    ): void {
      if (!(this as Writable & { muted?: boolean }).muted) {
        process.stdout.write(chunk);
      }
      cb();
    },
  }) as Writable & { muted: boolean };
  output.muted = false;
  return output;
}

type RlWithWriteHook = Interface & {
  _writeToOutput?: (stringToWrite: string) => void;
};

/**
 * TTY で非表示プロンプトを表示して 1 行入力する。
 * プロンプトは muted=false のまま同期書き込みし、その後に muted を有効化して
 * ユーザー入力を * で隠す（readline が _writeToOutput 経由でエコーするため）。
 * 入力ストリームが閉じた場合（EOF）は明示エラーを投げる。
 */
function askHidden(
  rl: RlWithWriteHook,
  output: Writable & { muted: boolean },
  query: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const onClose = (): void => {
      reject(
        new Error(
          `入力が終了しました（非対話の場合は USER_PASSWORD=<password> を指定してください）`,
        ),
      );
    };
    rl.once('close', onClose);
    try {
      output.muted = false;
      rl.question(query, (answer) => {
        rl.removeListener('close', onClose);
        output.muted = false;
        resolve(answer.trim());
      });
      // rl.question はプロンプトを同期書き込みするため、その後にマスクを有効化する
      output.muted = true;
    } catch (error) {
      rl.removeListener('close', onClose);
      reject(error);
    }
  });
}

/** TTY 向け: パスワードを 2 回対話入力する（入力は非表示）。 */
async function promptPasswordPair(): Promise<string> {
  const output = createMaskedOutput();
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const writeHook = rl as RlWithWriteHook;
  const originalWrite = writeHook._writeToOutput?.bind(rl);
  if (originalWrite) {
    writeHook._writeToOutput = (stringToWrite: string): void => {
      if (output.muted) {
        output.write('*');
      } else {
        originalWrite(stringToWrite);
      }
    };
  }
  try {
    const password = await askHidden(
      writeHook,
      output,
      'パスワード (8文字以上): ',
    );
    if (password.length < 8) {
      throw new Error('パスワードは 8 文字以上にしてください');
    }
    const again = await askHidden(writeHook, output, 'パスワード（確認）: ');
    if (password !== again) {
      throw new Error('パスワードが一致しません');
    }
    return password;
  } finally {
    output.muted = false;
    if (originalWrite) writeHook._writeToOutput = originalWrite;
    rl.close();
  }
}

/** パイプ入力向け: stdin の行を先読みして 2 行分（パスワード + 確認）を検証する。 */
async function readPipedPasswordPair(): Promise<string> {
  const lines: string[] = [];
  for await (const chunk of process.stdin) {
    const text =
      typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed) lines.push(trimmed);
    }
  }
  const password = lines[0];
  const again = lines[1];
  if (!password || password.length < 8) {
    throw new Error(
      'パスワードを 2 行（入力 + 確認）で渡してください。あるいは USER_PASSWORD=<password> を指定してください。',
    );
  }
  if (password !== again) {
    throw new Error('パスワードが一致しません');
  }
  return password;
}

async function confirmPassword(): Promise<string> {
  const envPassword = process.env['USER_PASSWORD'];
  if (envPassword) {
    if (envPassword.length < 8) {
      throw new Error('パスワードは 8 文字以上にしてください');
    }
    return envPassword;
  }
  if (process.stdin.isTTY === true) {
    return promptPasswordPair();
  }
  return readPipedPasswordPair();
}

async function run(): Promise<void> {
  const email = process.argv[2];
  if (!email?.includes('@')) {
    console.error(
      `usage: node --env-file=.dev.vars ${SCRIPT_NAME}.ts <email> [name]`,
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
