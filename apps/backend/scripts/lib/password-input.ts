// 管理者スクリプト共通: パスワード入力ヘルパー（非表示入力の対話 3 経路）。
// create-user.ts と reset-password.ts の両方から使う。
// - TTY 対話: パスワードを 2 回入力（エコーは * にマスク）
// - パイプ入力: stdin から 2 行（パスワード + 確認）を読む
// - 非対話: USER_PASSWORD 環境変数（CI・自動化向け）
import process from 'node:process';
import { createInterface, type Interface } from 'node:readline';
import { Writable } from 'node:stream';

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

/** 新パスワードを入力経路に応じて取得する（8 文字以上・2 回入力の一致を強制）。 */
export async function confirmPassword(): Promise<string> {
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
