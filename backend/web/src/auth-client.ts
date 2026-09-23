import { createAuthClient } from 'better-auth/client';
import { electronProxyClient } from '@better-auth/electron/proxy';

/**
 * sign-in ページ用クライアント。
 * 同一オリジンで Better Auth API を呼ぶため baseURL は "/"。
 * electron プラグイン（プロキシ側）で認証後の com.note-app.app:// 復帰を処理する。
 */
export const authClient = createAuthClient({
  baseURL: '/',
  plugins: [electronProxyClient({ protocol: { scheme: 'com.note-app.app' } })],
});
