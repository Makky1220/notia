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
  const fontSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFontSettingsRef = useRef<FontSettings | null>(null);
  const [osThemeId, setOsThemeId] = useState<OsThemeId>(getOsThemeId());
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [isCheckingForUpdates, setIsCheckingForUpdates] = useState(false);

  // ローカル変更を state と ref の両方へ反映する。ref を古いままにすると
  // settings:changed マージ時に古いフィールドが復活する。
  const updateLocalState = useCallback(
    (updater: (current: SettingsState) => SettingsState) => {
      const current = settingsRef.current;
      if (!current) return;
      const next = updater(current);
      settingsRef.current = next;
      setState(next);
    },
    [],
  );

  // フォント入力は毎キーストロークで永続化せず、入力が落ち着いてから保存する。
  const flushFontSettings = useCallback(() => {
    if (fontSaveTimerRef.current !== null) {
      clearTimeout(fontSaveTimerRef.current);
      fontSaveTimerRef.current = null;
    }
    const pending = pendingFontSettingsRef.current;
    if (!pending) return;
    pendingFontSettingsRef.current = null;
    void window.api.updateSettings({ fontSettings: pending });
  }, []);

  const scheduleFontSettingsSave = useCallback((next: FontSettings) => {
    pendingFontSettingsRef.current = next;
    if (fontSaveTimerRef.current !== null) {
      clearTimeout(fontSaveTimerRef.current);
    }
    fontSaveTimerRef.current = setTimeout(() => {
      fontSaveTimerRef.current = null;
      const pending = pendingFontSettingsRef.current;
      pendingFontSettingsRef.current = null;
      if (pending) {
        void window.api.updateSettings({ fontSettings: pending });
      }
    }, 300);
  }, []);

  // ウィンドウのフォーカスが外れたとき・アンマウント時に未保存の入力を書き出す。
  useEffect(() => {
    window.addEventListener('blur', flushFontSettings);
    return () => {
      window.removeEventListener('blur', flushFontSettings);
      flushFontSettings();
    };
  }, [flushFontSettings]);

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

  // フォント設定変更をプレビュー（Aa あア亜）へ反映する。
  const fontSettings = state?.fontSettings;
  useEffect(() => {
    if (!fontSettings) return;
    applyFontSettings(fontSettings);
  }, [fontSettings]);

  // 他ウィンドウ（メインウィンドウ等）からの設定変更を即座に反映する。
  useEffect(() => {
    const unsub = window.api.onSettingsChanged?.((next: unknown) => {
      const settings = next as {
        locale?: Locale;
        themeId?: string;
        fontSettings?: FontSettings;
        appearance?: { transparentBackground?: boolean };
        editor?: { livePreview?: boolean; vimMode?: boolean };
        graph?: GraphSettings;
        keymap?: Record<string, string>;
        vault?: { path?: string | null };
      };
      const current = settingsRef.current;
      if (!current) return;
      // メインウィンドウ等へは AppSettings（ネスト構造）が配信されるため、
      // このウィンドウのフラットな SettingsState へ明示的に写す。
      const merged: SettingsState = {
        locale: settings.locale ?? current.locale,
        themeId: settings.themeId ?? current.themeId,
        // 保存待ちのフォント入力を古い値で上書きしない。
        fontSettings:
          pendingFontSettingsRef.current ??
          settings.fontSettings ??
          current.fontSettings,
        transparentBackground:
          settings.appearance?.transparentBackground ??
          current.transparentBackground,
        livePreview: settings.editor?.livePreview ?? current.livePreview,
        vimMode: settings.editor?.vimMode ?? current.vimMode,
        graphSettings: settings.graph ?? current.graphSettings,
        keymapOverrides: settings.keymap ?? current.keymapOverrides,
        vaultPath:
          settings.vault?.path !== undefined
            ? settings.vault.path
            : current.vaultPath,
        gitEnabled: current.gitEnabled,
      };
      settingsRef.current = merged;
      setState(merged);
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
        updateLocalState((s) => ({ ...s, locale: next }));
      }}
      themeId={effectiveThemeId}
      onSelectTheme={(id) => {
        void window.api.updateSettings({ themeId: id });
        updateLocalState((s) => ({ ...s, themeId: id }));
        applyTheme(resolveEffectiveThemeId(id, osThemeId));
      }}
      fontSettings={state.fontSettings}
      onChangeFontSettings={(s) => {
        updateLocalState((st) => ({ ...st, fontSettings: s }));
        scheduleFontSettingsSave(s);
      }}
      transparentBackground={state.transparentBackground}
      onChangeTransparentBackground={(enabled) => {
        void window.api.updateSettings({
          appearance: { transparentBackground: enabled },
        });
        updateLocalState((st) => ({ ...st, transparentBackground: enabled }));
      }}
      livePreview={state.livePreview}
      onChangeLivePreview={(enabled) => {
        void window.api.updateSettings({ editor: { livePreview: enabled } });
        updateLocalState((st) => ({ ...st, livePreview: enabled }));
      }}
      vimMode={state.vimMode}
      onChangeVimMode={(enabled) => {
        void window.api.updateSettings({ editor: { vimMode: enabled } });
        updateLocalState((st) => ({ ...st, vimMode: enabled }));
      }}
      platform={window.api.platform}
      keymapOverrides={state.keymapOverrides}
      onChangeKeymap={(next) => {
        void window.api.updateSettings({ keymap: next });
        updateLocalState((st) => ({ ...st, keymapOverrides: next }));
      }}
      graphSettings={state.graphSettings}
      onChangeGraphSettings={(next) => {
        void window.api.updateSettings({ graph: next });
        updateLocalState((st) => ({ ...st, graphSettings: next }));
      }}
      vaultPath={state.vaultPath}
      gitEnabled={state.gitEnabled}
      onChooseVault={async () => {
        const res = await window.api.chooseVault();
        if (res) {
          void window.api.updateSettings({ vault: { path: res.path } });
          updateLocalState((st) => ({
            ...st,
            vaultPath: res.path,
            gitEnabled: res.gitEnabled,
          }));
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
