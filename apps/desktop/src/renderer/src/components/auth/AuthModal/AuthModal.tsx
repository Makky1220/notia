import { LogIn, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AuthUser } from '@note-app/sync-contract';

import { Button } from '../../ui/Button';

interface Props {
  open: boolean;
  onClose: () => void;
  onSignedIn: (user: AuthUser) => void;
}

const inputClass =
  'w-full rounded-md border border-app-border-strong bg-app-surface px-3 py-2 text-sm text-app-text-primary transition-colors outline-none hover:border-app-accent focus:border-app-accent';

/**
 * アプリ内ログインモーダル（Email+Password）。
 * main プロセス (auth:sign-in) で better-auth の signIn.email を呼び、
 * セッションは暗号化ストレージに永続化される。
 * サインアップは無効（disableSignUp）のため、アカウントは管理者が発行する。
 */
export const AuthModal = ({ open, onClose, onSignedIn }: Props) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setEmail('');
      setPassword('');
      setError(null);
      setSubmitting(false);
      emailRef.current?.focus();
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await window.api.signIn({ email, password });
      if (result.ok && result.user) {
        onSignedIn(result.user);
        onClose();
      } else {
        setError(result.error ?? 'サインインに失敗しました');
      }
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : 'サインインに失敗しました',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-[min(360px,92vw)] overflow-hidden rounded-lg border border-app-border-strong bg-app-window shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-app-border px-4 py-3">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-app-text-primary">
            <LogIn size={14} />
            サインイン
          </h2>
          <Button variant="icon" size="sm" onClick={onClose} title="Close">
            <X size={16} />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 p-4">
          <div className="space-y-1">
            <label
              htmlFor="auth-email"
              className="text-xs font-medium text-app-text-secondary"
            >
              メールアドレス
            </label>
            <input
              ref={emailRef}
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              spellCheck={false}
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="auth-password"
              className="text-xs font-medium text-app-text-secondary"
            >
              パスワード
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </div>

          {error && (
            <p className="text-xs text-app-danger" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? 'サインイン中…' : 'サインイン'}
          </Button>

          <p className="text-center text-[11px] text-app-text-muted">
            新規登録は受け付けていません。アカウントは管理者が発行します。
          </p>
        </form>
      </div>
    </div>
  );
};
