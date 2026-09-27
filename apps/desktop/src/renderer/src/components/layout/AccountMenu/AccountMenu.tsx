import { LogIn, RefreshCw, LogOut, Cloud, CloudOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AuthUser, SyncStatus } from '@note-app/sync-contract';

import { Button } from '../../ui/Button';
import { AuthModal } from '../../auth/AuthModal';

type SyncState = SyncStatus['state'];

const STATE_LABEL: Record<SyncState, string> = {
  'signed-out': 'サインインしていません',
  idle: '同期済み',
  syncing: '同期中…',
  offline: 'オフライン',
  error: '同期エラー',
};

function SyncDot({ state }: { state: SyncState }) {
  const color =
    state === 'idle'
      ? 'bg-app-success'
      : state === 'syncing'
        ? 'bg-app-warning animate-pulse'
        : state === 'offline'
          ? 'bg-app-danger'
          : state === 'error'
            ? 'bg-app-danger'
            : 'bg-app-text-muted';
  return <span className={`h-2 w-2 shrink-0 rounded-full ${color}`} />;
}

/**
 * アカウントメニュー（ヘッダー右端）。
 * アプリ内ログインモーダル (Email+Password) + 同期エンジンのステータス (window.api.*) を購読する。
 */
export const AccountMenu = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // 認証状態: 初期取得 + ブリッジ購読 + main エンジンへの通知
  useEffect(() => {
    let disposed = false;
    void window
      .getUser()
      .then((next) => {
        if (!disposed) setUser(next);
      })
      .catch(() => {});
    const offAuthenticated = window.onAuthenticated?.((next) => {
      setUser(next);
      void window.api.notifyAuthChanged(next);
    });
    const offUpdated = window.onUserUpdated?.((next) => {
      setUser(next);
      void window.api.notifyAuthChanged(next);
    });
    return () => {
      disposed = true;
      offAuthenticated?.();
      offUpdated?.();
    };
  }, []);

  // 同期ステータスを購読
  useEffect(() => {
    void window.api
      .getSyncStatus()
      .then(setStatus)
      .catch(() => {});
    return window.api.onSyncStatus(setStatus);
  }, []);

  // メニューの外側クリックで閉じる
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent): void => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const handleSignIn = (): void => {
    setAuthModalOpen(true);
  };

  const handleSignedIn = (next: AuthUser): void => {
    setUser(next);
    void window.api.notifyAuthChanged(next);
  };

  const handleSignOut = (): void => {
    setMenuOpen(false);
    void window.signOut?.().then(() => {
      setUser(null);
      void window.api.notifyAuthChanged(null);
    });
  };

  const handleSyncNow = async (): Promise<void> => {
    setSyncingNow(true);
    try {
      const next = await window.api.pullNow();
      setStatus(next);
    } catch {
      // ステータスは onSyncStatus 経由で更新される
    } finally {
      setSyncingNow(false);
      setMenuOpen(false);
    }
  };

  const initials = user?.name?.trim().slice(0, 1)?.toUpperCase() ?? '?';

  // 未ログイン: 「Sign in」ボタン
  if (!user) {
    return (
      <>
        <div
          style={{ WebkitAppRegion: 'no-drag' } as any}
          className="flex shrink-0 items-center gap-1 px-2"
        >
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5"
            onClick={handleSignIn}
          >
            <LogIn size={14} />
            <span>Sign in</span>
          </Button>
        </div>
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSignedIn={handleSignedIn}
        />
      </>
    );
  }

  return (
    <>
      <div
        ref={menuRef}
        style={{ WebkitAppRegion: 'no-drag' } as any}
        className="relative shrink-0 px-2"
      >
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-app-accent-active text-xs font-bold text-app-accent-fg transition-colors hover:opacity-80"
          title={user.name || user.email}
        >
          {user.image ? (
            <img
              src={user.image}
              alt=""
              className="h-full w-full rounded-full object-cover"
            />
          ) : (
            initials
          )}
        </button>

        {menuOpen && (
          <div className="absolute top-8 right-0 z-50 w-64 overflow-hidden rounded-lg border border-app-border bg-app-bg shadow-xl">
            <div className="border-b border-app-border px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-app-text-primary">
                {user.name}
              </p>
              <p className="truncate text-xs text-app-text-muted">
                {user.email}
              </p>
            </div>

            <div className="space-y-1 px-3 py-2">
              <div className="flex items-center gap-2 text-xs text-app-text-secondary">
                <SyncDot state={status?.state ?? 'signed-out'} />
                <span>{STATE_LABEL[status?.state ?? 'signed-out']}</span>
                {status?.state === 'offline' && status.error && (
                  <span className="ml-auto max-w-28 truncate text-app-text-muted">
                    {status.error}
                  </span>
                )}
              </div>
              {status?.lastSyncedAt ? (
                <p className="text-[11px] text-app-text-muted">
                  最終同期 {new Date(status.lastSyncedAt).toLocaleString()}
                </p>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-1.5"
                onClick={() => void handleSyncNow()}
                disabled={syncingNow || status?.state === 'syncing'}
              >
                <RefreshCw
                  size={14}
                  className={syncingNow ? 'animate-spin' : ''}
                />
                <span>{syncingNow ? '同期中…' : '今すぐ同期'}</span>
              </Button>
            </div>

            <div className="border-t border-app-border p-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start gap-1.5"
                onClick={handleSignOut}
              >
                <LogOut size={14} />
                <span>サインアウト</span>
              </Button>
            </div>

            {status?.state === 'offline' && (
              <div className="flex items-center gap-1.5 border-t border-app-border px-3 py-1.5 text-[11px] text-app-text-muted">
                <CloudOff size={12} />
                <span>Turso に接続できません</span>
              </div>
            )}
            {user.email && status?.state === 'idle' && (
              <div className="flex items-center gap-1.5 border-t border-app-border px-3 py-1.5 text-[11px] text-app-text-muted">
                <Cloud size={12} />
                <span>Turso ミラーと同期しています</span>
              </div>
            )}
          </div>
        )}
      </div>
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSignedIn={handleSignedIn}
      />
    </>
  );
};
