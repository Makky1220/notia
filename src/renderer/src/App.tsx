import { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';
import { Header } from './components/layout/Header';
import { MarkdownEditor } from './components/editor/MarkdownEditor';
import { SettingsModal } from './components/settings/SettingsModal';
import { useAppShortcuts } from './hooks/useAppShortcuts';
import {
  applyFontSettings,
  DEFAULT_FONT_SETTINGS,
  type FontSettings,
} from './lib/fonts';
import {
  applyTheme,
  configurePluginPersistence,
  DEFAULT_THEME_ID,
  hydrateDisabledPlugins,
  isPluginEnabled,
} from './plugins';
import {
  clearLegacySettings,
  readLegacySettingsSeed,
} from './lib/legacy-settings';
import type { ViewMode } from './lib/types';

const DEFAULT_NOTE_TITLE = 'Untitled';

function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('editor');
  const [title, setTitle] = useState(DEFAULT_NOTE_TITLE);
  const [content, setContent] = useState('');
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [fontSettings, setFontSettings] = useState<FontSettings>(
    DEFAULT_FONT_SETTINGS,
  );
  const [vimMode, setVimMode] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const settingsReadyRef = useRef(false);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showStatus = useCallback((message: string) => {
    setStatus(message);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => setStatus(null), 2000);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      let loaded = await window.api.readSettings();
      if (!loaded) {
        const seed = readLegacySettingsSeed();
        loaded = await window.api.updateSettings(seed);
        clearLegacySettings();
      }
      if (cancelled) return;
      hydrateDisabledPlugins(loaded.disabledPlugins);
      configurePluginPersistence((ids) => {
        void window.api.updateSettings({ disabledPlugins: ids });
      });
      const themeValid =
        loaded.themeId === DEFAULT_THEME_ID || isPluginEnabled(loaded.themeId);
      settingsReadyRef.current = true;
      setThemeId(themeValid ? loaded.themeId : DEFAULT_THEME_ID);
      setFontSettings(loaded.fontSettings);
      setVimMode(loaded.vimMode);
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    applyTheme(themeId);
    if (settingsReadyRef.current) {
      void window.api.updateSettings({ themeId });
    }
  }, [themeId]);

  useEffect(() => {
    applyFontSettings(fontSettings);
    if (settingsReadyRef.current) {
      void window.api.updateSettings({ fontSettings });
    }
  }, [fontSettings]);

  useEffect(() => {
    if (settingsReadyRef.current) {
      void window.api.updateSettings({ vimMode });
    }
  }, [vimMode]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const cycleViewMode = useCallback(() => {
    setViewMode((mode) =>
      mode === 'editor' ? 'split' : mode === 'split' ? 'preview' : 'editor',
    );
  }, []);

  const handleSave = useCallback(() => {
    showStatus('Saved (in-memory; sync arrives with Turso)');
  }, [showStatus]);

  useAppShortcuts({
    onSave: handleSave,
    onOpenSettings: () => setIsSettingsOpen(true),
    onCycleViewMode: cycleViewMode,
    onEscape: () => setIsSettingsOpen(false),
  });

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-app-window text-app-text-primary">
      <main className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Header />
        <div className="min-h-0 flex-1">
          <MarkdownEditor
            title={title}
            content={content}
            viewMode={viewMode}
            vimEnabled={vimMode}
            onTitleChange={setTitle}
            onContentChange={setContent}
            onViewModeChange={setViewMode}
          />
        </div>
      </main>
      <SettingsModal
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        themeId={themeId}
        onSelectTheme={setThemeId}
        fontSettings={fontSettings}
        onChangeFontSettings={setFontSettings}
        vimMode={vimMode}
        onVimModeChange={setVimMode}
      />
      {status && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-30 rounded-lg border border-app-accent bg-app-surface px-3 py-2 text-xs font-medium text-app-text-primary shadow-lg">
          {status}
        </div>
      )}
    </div>
  );
}

export default App;
