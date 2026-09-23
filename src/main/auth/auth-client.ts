import { createAuthClient } from 'better-auth/client';
import { electronClient } from '@better-auth/electron/client';
import { storage } from '@better-auth/electron/storage';

/**
 * 同期/認証サーバーのベース URL。
 * 開発中はローカル `wrangler dev` (http://localhost:8787)、
 * 本番はデプロイ先 URL を `NOTE_APP_AUTH_URL` で注入する。
 */
export const AUTH_BASE_URL =
  process.env['NOTE_APP_AUTH_URL'] ?? 'http://localhost:8787';

/** ディープリンク用カスタムスキーム (RFC 8252 の reverse domain notation)。 */
export const PROTOCOL_SCHEME = 'com.note-app.app';

/**
 * Electron main プロセス用 auth クライアント。
 * - システムブラウザで OAuth → com.note-app.app:// のディープリンクで復帰
 * - セッション/クッキーは `conf` ストレージに永続化
 */
export const authClient = createAuthClient({
  baseURL: AUTH_BASE_URL,
  plugins: [
    electronClient({
      signInURL: `${AUTH_BASE_URL}/sign-in`,
      protocol: { scheme: PROTOCOL_SCHEME },
      storage: storage(),
    }),
  ],
});

/** 同期 API 呼び出しに添付するセッションクッキー（未ログインなら null）。 */
export function getRequestCookie(): string | null {
  const cookie = authClient.getCookie();
  return cookie && cookie.length > 0 ? cookie : null;
}
