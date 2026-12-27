import {
  StrictMode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/themes/default-dark.css';
import './styles/themes/default-light.css';
import './styles/themes/one-dark.css';
import './styles/themes/one-light.css';
import './styles/themes/kanagawa-wave.css';
import './styles/themes/kanagawa-wave-light.css';
import './styles/themes/kanagawa-dragon.css';
import './styles/themes/kanagawa-dragon-light.css';
import './styles/themes/kanagawa-lotus.css';
import './styles/themes/solarized-dark.css';
import './styles/themes/solarized-light.css';
import './styles/themes/nord.css';
import './styles/themes/nord-light.css';
import { SettingsModal } from './components/settings/SettingsModal';
import {
  applyFontSettings,
  DEFAULT_FONT_SETTINGS,
  type FontSettings,
} from './lib/fonts';
import { applyTheme } from './plugins';
import { getOsThemeId, observeOsTheme, type OsThemeId } from './lib/os-theme';
import { resolveEffectiveThemeId, isBuiltinTheme } from './lib/builtin-themes';
import { type GraphSettings } from '#shared/graph-settings';
import type { Locale } from '#shared/locale';
import type { UpdateStatus } from '#shared/update-status';

// モジュール読み込み直前にOSデフォルトテーマを適用し、
// レンダリング前のコンテンツのちらつき（FOUC）を防ぐ。
applyTheme(getOsThemeId());
applyFontSettings(DEFAULT_FONT_SETTINGS);

interface SettingsState {
  locale: Locale;
  themeId: string;
  fontSettings: FontSettings;
  transparentBackground: boolean;
  livePreview: boolean;
  vimMode: boolean;
  graphSettings: GraphSettings;
  keymapOverrides: Record<string, string>;
  vaultPath: string | null;
  gitEnabled: boolean;
}

export function SettingsWindow() {
  const [state, setState] = useState<SettingsState | null>(null);
  const settingsRef = useRef<SettingsState | null>(null);
  const [osThemeId, setOsThemeId] = useState<OsThemeId>(getOsThemeId());
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [isCheckingForUpdates, setIsCheckingForUpdates] = useState(false);

  // OSの外観モード変更を追跡し、実効テーマを再計算する。
  useEffect(() => {
    const unsub = observeOsTheme(setOsThemeId);
    return unsub;
  }, []);

  const loadSettings = useCallback(async () => {
    const loaded = await window.api.readSettings();
    const vault = await window.api.getVault();
    // App.tsx と同様に無効なテーマ ID は OS デフォルトへフォールバックする。
    const themeId = isBuiltinTheme(loaded.themeId)
      ? loaded.themeId
      : getOsThemeId();
    const next: SettingsState = {
      locale: loaded.locale,
      themeId,
      fontSettings: loaded.fontSettings,
      transparentBackground: loaded.appearance.transparentBackground,
      livePreview: loaded.editor.livePreview,
      vimMode: loaded.editor.vimMode,
      graphSettings: loaded.graph,
      keymapOverrides: loaded.keymap ?? {},
      vaultPath: vault.path,
      gitEnabled: vault.gitEnabled,
    };
    settingsRef.current = next;
    setState(next);
    try {
      setCurrentVersion(await window.api.getAppVersion());
    } catch {
      // バージョン取得に失敗しても設定ウィンドウは開く
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  // 保存済みテーマとOSテーマから実効テーマIDを解決する。
  const effectiveThemeId = useMemo(() => {
    if (!state) return getOsThemeId();
    return resolveEffectiveThemeId(state.themeId, osThemeId);
  }, [state, osThemeId]);

  // 実効テーマが変わったら設定ウィンドウにも適用する。
  useEffect(() => {
    if (!state) return;
    applyTheme(effectiveThemeId);
  }, [state, effectiveThemeId]);

  // 他ウィンドウ（メインウィンドウ等）からの設定変更を即座に反映する。
  useEffect(() => {
    const unsub = window.api.onSettingsChanged?.((next: unknown) => {
      const settings = next as Partial<SettingsState>;
      const merged = { ...(settingsRef.current ?? {}), ...settings };
      settingsRef.current = merged as SettingsState;
      setState(merged as SettingsState);
    });
    return () => unsub?.();
  }, []);

  // アップデート状態をリアルタイムで反映する。
  useEffect(() => {
    const off = window.api.onUpdateStatus((status) => {
      setUpdateStatus(status);
      setIsCheckingForUpdates(status.state === 'checking');
    });
    return () => off();
  }, []);

  const handleCheckForUpdates = useCallback(async () => {
    setIsCheckingForUpdates(true);
    try {
      const status = await window.api.checkForUpdates();
      setUpdateStatus(status);
    } catch {
      // エラーは checkForUpdates / onUpdateStatus 側でハンドル済み
    } finally {
      setIsCheckingForUpdates(false);
    }
  }, []);

  const handleInstallUpdate = useCallback(async () => {
    try {
      await window.api.installUpdate();
      // quitAndInstall は戻らないはず
    } catch {
      // 失敗しても UI は変えない
    }
  }, []);

  if (!state) return null;

  return (
    <SettingsModal
      open
      onClose={() => window.close()}
      standalone
      locale={state.locale}
      onChangeLocale={(next) => {
        void window.api.updateSettings({ locale: next });
        setState((s) => (s ? { ...s, locale: next } : s));
      }}
      themeId={effectiveThemeId}
      onSelectTheme={(id) => {
        void window.api.updateSettings({ themeId: id });
        setState((s) => (s ? { ...s, themeId: id } : s));
        applyTheme(resolveEffectiveThemeId(id, osThemeId));
      }}
      fontSettings={state.fontSettings}
      onChangeFontSettings={(s) => {
        void window.api.updateSettings({ fontSettings: s });
        setState((st) => (st ? { ...st, fontSettings: s } : st));
      }}
      transparentBackground={state.transparentBackground}
      onChangeTransparentBackground={(enabled) => {
        void window.api.updateSettings({
          appearance: { transparentBackground: enabled },
        });
        setState((st) => (st ? { ...st, transparentBackground: enabled } : st));
      }}
      livePreview={state.livePreview}
      onChangeLivePreview={(enabled) => {
        void window.api.updateSettings({ editor: { livePreview: enabled } });
        setState((st) => (st ? { ...st, livePreview: enabled } : st));
      }}
      vimMode={state.vimMode}
      onChangeVimMode={(enabled) => {
        void window.api.updateSettings({ editor: { vimMode: enabled } });
        setState((st) => (st ? { ...st, vimMode: enabled } : st));
      }}
      platform={window.api.platform}
      keymapOverrides={state.keymapOverrides}
      onChangeKeymap={(next) => {
        void window.api.updateSettings({ keymap: next });
        setState((st) => (st ? { ...st, keymapOverrides: next } : st));
      }}
      graphSettings={state.graphSettings}
      onChangeGraphSettings={(next) => {
        void window.api.updateSettings({ graph: next });
        setState((st) => (st ? { ...st, graphSettings: next } : st));
      }}
      vaultPath={state.vaultPath}
      gitEnabled={state.gitEnabled}
      onChooseVault={async () => {
        const res = await window.api.chooseVault();
        if (res) {
          void window.api.updateSettings({ vault: { path: res.path } });
          setState((st) =>
            st
              ? { ...st, vaultPath: res.path, gitEnabled: res.gitEnabled }
              : st,
          );
        }
      }}
      currentVersion={currentVersion}
      updateStatus={updateStatus}
      isCheckingForUpdates={isCheckingForUpdates}
      onCheckForUpdates={handleCheckForUpdates}
      onInstallUpdate={handleInstallUpdate}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsWindow />
  </StrictMode>,
);
