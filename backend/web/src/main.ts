import { authClient } from './auth-client';

// Electron クライアントが付与した PKCE/state パラメータを保持する
const params = new URLSearchParams(window.location.search);
const query = Object.fromEntries(params.entries());

const errorEl = document.querySelector<HTMLElement>('#error');
const codeEl = document.querySelector<HTMLElement>('#code');
const codeHintEl = document.querySelector<HTMLElement>('#code-hint');
const googleBtn = document.querySelector<HTMLButtonElement>('#google');
const githubBtn = document.querySelector<HTMLButtonElement>('#github');

function showError(error: unknown): void {
  if (!errorEl) return;
  errorEl.textContent =
    error instanceof Error ? error.message : 'サインインに失敗しました';
}

// 認証完了後のディープリンク (com.note-app.app://) への復帰をセットアップ
authClient.ensureElectronRedirect();

// 手動コード入力フォールバック用のコード表示
function showManualCode(): void {
  const code = authClient.electron.getAuthorizationCode();
  if (code && codeEl && codeHintEl) {
    codeEl.textContent = code;
    codeHintEl.hidden = false;
  }
}

function bind(
  selector: string,
  provider: 'google' | 'github',
): void {
  const btn = document.querySelector<HTMLButtonElement>(selector);
  btn?.addEventListener('click', (event) => {
    event.preventDefault();
    btn.disabled = true;
    authClient.signIn
      .social({ provider, fetchOptions: { query } })
      .catch((error: unknown) => {
        btn.disabled = false;
        showError(error);
      });
  });
}

googleBtn && bind('#google', 'google');
githubBtn && bind('#github', 'github');

showManualCode();